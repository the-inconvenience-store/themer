# Release checklist

Use this checklist from the release commit. Building, packing, testing, and `crust publish --dry-run` are local steps. Only the publish step uploads packages.

## 1. Decide what to ship

- [ ] Confirm the staged npm packages carry the [MIT license](../LICENSE). Keep the root source package `private: true`; Crust stages separate npm packages.
- [ ] Confirm npm publish access to `@the-inconvenience-store` and check `publishConfig.access: public` in the launcher and every staged platform manifest.
- [ ] Choose a new `package.json` version and confirm it is unused for the launcher and each selected platform package. If resuming a partial publish, use the unchanged staged packages from the same release instead of bumping or replacing the version.
- [ ] Smoke-test the configured release targets: Apple Silicon macOS, Linux x64 (glibc), and Linux ARM64 (glibc). The Linux baseline is Debian 12 (glibc 2.36); AMD64 can be tested under emulation. Alpine/musl, older glibc, and Intel Mac are not covered.
- [ ] After setting the release version, run `bun run changelog`, review `CHANGELOG.md`, and commit it with the release changes. The generator rebuilds the file from Conventional Commits and `v<version>` Git tags. Use `bun run changelog --stdout` to preview without writing.

## 2. Verify the release

Use the pinned Bun version and Node.js 24 or newer with npm. Run the source checks from the checkout:

```sh
bun install --frozen-lockfile
bun run format:check
bun run lint
bun run typecheck
bun test
bun audit
```

On each intended platform, build and test the same release commit:

```sh
bun run build --target host
bun run package:smoke
```

The smoke test packs and installs the staged npm launcher and platform package offline. From outside the checkout it checks the installed launcher, quickstart and install guide, starter, bundled lookups, template export, and native output. It also invokes the standalone binary with no runtime on `PATH`.

- [ ] Record the tested platform, Node/npm versions, and smoke result for each release target.
- [ ] Load the bundled themes in their apps using the [installation guide](install.md). Record each app version and a visible color or native highlight that matches the generated theme.
- [ ] Stage the final release set with `bun run build`. This uses the [Crust targets](https://crustjs.com/docs/modules/crust#supported-targets) in `package.json`. Each build replaces `.crust/`; run host-only smoke builds before staging the full set.
- [ ] Run `bun run crust publish --dry-run`. Check `.crust/manifest.json` for the version and exact platform set. Check that each Linux package declares `libc: ["glibc"]`, and that the launcher pins all platform packages at the release version. The plan should publish platform packages before the launcher.

## 3. Publish and test from npm

- [ ] Once the release is approved and npm authentication is ready, run `bun run crust publish` from the checkout. If publishing stops partway through, rerun from the same stage; Crust skips versions that already exist.
- [ ] Set `THEMER_RELEASE_VERSION` to the version just published, then run the public install smoke on each supported platform:

```sh
(
  set -e
  work=$(mktemp -d)
  trap 'rm -rf "$work"' EXIT
  cd "$work"
  export XDG_CONFIG_HOME="$work/config"
  export npm_config_cache="$work/npm-cache"
  package="@the-inconvenience-store/themer@${THEMER_RELEASE_VERSION:?Set the released version}"
  npx --yes "$package" --version
  npx --yes "$package" docs quickstart
  npx --yes "$package" docs install
  npx --yes "$package" new twilight
  npx --yes "$package" build twilight --target kitty --target omp --out ./preview --json > result.json
  node -e 'if (require("./result.json").ok !== true) process.exit(1)'
  test -s preview/kitty/twilight.conf
  test -s preview/omp/twilight.json
)
```

The command should report the released version and print both offline guides.

- [ ] Tag the verified release commit `v<version>` (for example, `v0.1.0`). Use that version’s entry in `CHANGELOG.md` for the release notes and add the verified platforms and install command.
