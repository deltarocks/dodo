{
  lib,
  path,
  stdenv,
  rustPlatform,
  fetchFromGitHub,
  symlinkJoin,
  writeShellScript,
  runCommand,
  rust-bindgen,
  rustToolchain,
  llvmPackages,
  python3,
  gn,
  ninja,
  ndkRoot,
  minSdk,
  triple,
  simulate ? null,
}:
let
  isAndroid = lib.hasSuffix "-android" triple;
  ndkLlvm = "${ndkRoot}/toolchains/llvm/prebuilt/linux-x86_64";
  clangMajor = lib.versions.major llvmPackages.clang.version;

  chooseClang =
    name:
    writeShellScript name ''
      case " $* " in
        *" --target=x86_64-linux-android"* | *" --target=aarch64-linux-android"*) exec ${llvmPackages.clang-unwrapped}/bin/${name} -resource-dir=${llvmPackages.clang-unwrapped.lib}/lib/clang/${clangMajor} "$@" ;;
        *) exec ${llvmPackages.clang}/bin/${name} "$@" ;;
      esac
    '';

  clangBasePath = runCommand "rusty-v8-android-llvm" { } ''
    mkdir -p $out/bin $out/lib/clang/${clangMajor}/lib
    ln -s ${llvmPackages.llvm}/bin/* ${llvmPackages.lld}/bin/* $out/bin/
    ln -s ${chooseClang "clang"} $out/bin/clang
    ln -s ${chooseClang "clang++"} $out/bin/clang++
    ln -s ${llvmPackages.clang-unwrapped.lib}/lib/clang/${clangMajor}/include $out/lib/clang/${clangMajor}/include
    mkdir -p $out/lib/clang/${clangMajor}/lib/${stdenv.hostPlatform.config}
    ln -s ${llvmPackages.compiler-rt}/lib/linux/libclang_rt.builtins-* \
      $out/lib/clang/${clangMajor}/lib/${stdenv.hostPlatform.config}/libclang_rt.builtins.a
    ln -s ${ndkLlvm}/lib/clang/*/lib/linux $out/lib/clang/${clangMajor}/lib/linux
  '';

  rustSysroot = symlinkJoin {
    name = "rusty-v8-android-rust";
    paths = [
      rustToolchain
      rust-bindgen
      llvmPackages.libclang.lib
    ];
  };
in
rustPlatform.buildRustPackage (finalAttrs: {
  pname = "rusty-v8-${triple}${lib.optionalString (simulate != null) "-simulating-${simulate}"}";
  version = "152.2.0";

  src = fetchFromGitHub {
    owner = "denoland";
    repo = "rusty_v8";
    tag = "v${finalAttrs.version}";
    fetchSubmodules = true;
    hash = "sha256-kMO0+BGkVpgeo1mURRFN5D+uHYiGWaCuxUe7cXyS6YY=";
  };

  cargoHash = "sha256-4yRNwS0fJuqlDEsrLb4aM35aGcez/n6+H4US5A6md18=";

  patches =
    map (name: "${path}/pkgs/by-name/de/deno/rusty-v8/${name}") [
      "librusty_v8_no_downloads.patch"
      "gn_inputs_fix.patch"
      "c_additional_outputs.patch"
    ]
    ++ lib.optional (simulate != null) ./v8-simulator-unwrap.patch;

  nativeBuildInputs = [
    python3
    llvmPackages.lld
  ];

  postPatch = ''
    sed -i '/target_os="android"/,/^    }/s/gn_args.push("use_sysroot=true".to_string());//' build.rs
    sed -i 's|^  android_ndk_root = .*|&\n  android_ndk_version = "${baseNameOf ndkRoot}"|' build/config/android/config.gni
    ln -s ${rustSysroot} third_party/rust-toolchain
    ln -s ${ndkRoot} third_party/android_ndk
    mkdir -p third_party/android_toolchain third_party/android_platform/development/scripts third_party/catapult/tracing
    echo 'group("stack_py") { }' > third_party/android_platform/development/scripts/BUILD.gn
    echo 'group("convert_chart_json") { }' > third_party/catapult/tracing/BUILD.gn
    ln -s ${ndkRoot} third_party/android_toolchain/ndk
  '';

  env = {
    V8_FROM_SOURCE = 1;
    PYTHON = "python3";
    NINJA = lib.getExe ninja;
    GN = lib.getExe gn;
    RUSTC_BOOTSTRAP = 1;
    LIBCLANG_PATH = lib.makeLibraryPath [ llvmPackages.libclang ];
    CLANG_BASE_PATH = clangBasePath;
    CLANG_PATH = chooseClang "clang";
    EXTRA_GN_ARGS = lib.concatStringsSep " " (
      [ "use_sysroot=false" ]
      ++ lib.optional isAndroid "android_ndk_api_level=${toString minSdk}"
      ++ [
        "v8_monolithic_for_shared_library=true"
        "clang_version=\"${clangMajor}\""
        "rustc_version=\"${rustToolchain.version or "stable"}\""
        "rust_sysroot_absolute=\"${rustSysroot}\""
        "rust_bindgen_root=\"${rustSysroot}\""
      ]
      ++ lib.optionals (simulate != null) [
        "v8_target_cpu=\"${simulate}\""
        "use_glib=false"
      ]
      ++ lib.optional (lib.hasPrefix "aarch64" triple) "arm_control_flow_integrity=\"none\""
    );
  }
  // lib.optionalAttrs isAndroid {
    "BINDGEN_EXTRA_CLANG_ARGS_${builtins.replaceStrings [ "-" ] [ "_" ] triple}" =
      "--sysroot=${ndkLlvm}/sysroot";
    "CARGO_TARGET_${lib.toUpper (builtins.replaceStrings [ "-" ] [ "_" ] triple)}_LINKER" =
      "${ndkLlvm}/bin/${triple}${toString minSdk}-clang";
  };

  hardeningDisable = [
    "libcxxhardeningfast"
    "fortify3"
  ];

  buildPhase = ''
    runHook preBuild
    export PATH=${rustToolchain}/bin:$PATH
    cargo build --release --offline --lib --target ${triple} -j $NIX_BUILD_CORES
    runHook postBuild
  '';

  installPhase = ''
    runHook preInstall
    gn_out=$(find target/${triple}/release -name gn_out -type d)
    mkdir -p $out
    gzip -c "$gn_out/obj/librusty_v8.a" > $out/librusty_v8_release_${triple}.a.gz
    install -m644 "$gn_out/src_binding.rs" $out/src_binding_release_${triple}.rs
    runHook postInstall
  '';

  doCheck = false;
  dontFixup = true;
  requiredSystemFeatures = [ "big-parallel" ];
})
