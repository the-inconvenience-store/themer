# Release checklist

Use this checklist from the release commit. Building, packing, testing, and `crust publish --dry-run` are local steps. Only the publish step uploads packages.

## 1. Decide what to ship

- [ ] Confirm the staged npm packages carry the [MIT license](../LICENSE). Keep the root source package `private: true`; Crust stages separate npm packages.
- [ ] Confirm npm publish access to `@the-inconvenience-store` and check `publishConfig.access: public` in both staged package manifests.
- [ ] Choose a new `package.json` version and confirm it is unused for the launcher and each selected platform package. If resuming a partial publish, use the unchanged staged packages from the same release instead of bumping or replacing the version.
- [ ] List only platforms that pass the package smoke test. Apple Silicon macOS is verified; Linux and Intel Mac are not yet verified. Treat Linux glibc and musl as separate targets.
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

The smoke test packs and installs the staged npm launcher and platform package offline. From outside the checkout it checks the installed launcher, quickstart, starter, bundled lookups, template export, and native output. It also invokes the standalone binary with no runtime on `PATH`.

- [ ] Record the tested platform, Node/npm versions, and smoke result for each release target.
- [ ] Load the bundled themes in their apps using [the manual installation steps](quickstart.md#4-install-manually). Record each app version and a visible color or native highlight that matches the generated theme.
- [ ] Stage the final release set with `bun run build`. For more than one platform, pass a `--target` flag for each verified [Crust target](https://crustjs.com/docs/modules/crust#supported-targets). Each build replaces `.crust/`; keep the final stage intact through publication.
- [ ] Run `bun run crust publish --dry-run`. Check `.crust/manifest.json` for the intended package version and platform set. The plan should publish platform packages before the root launcher.

## 3. Publish and test from npm

- [ ] Once the release is approved and npm authentication is ready, run `bun run crust publish` from the checkout. If publishing stops partway through, rerun from the same stage; Crust skips versions that already exist.
- [ ] Run the public install smoke on each supported platform. Use the released version in place of `0.1.0` if different:

```sh
(
  set -e
  work=$(mktemp -d)
  trap 'rm -rf "$work"' EXIT
  cd "$work"
  export XDG_CONFIG_HOME="$work/config"
  export npm_config_cache="$work/npm-cache"
  npx --yes @the-inconvenience-store/themer@0.1.0 --version
  npx --yes @the-inconvenience-store/themer@0.1.0 docs quickstart
  npx --yes @the-inconvenience-store/themer@0.1.0 new twilight
  npx --yes @the-inconvenience-store/themer@0.1.0 build twilight --target kitty --target omp --out ./preview --json > result.json
  node -e 'if (require("./result.json").ok !== true) process.exit(1)'
  test -s preview/kitty/theme.conf
  test -s preview/omp/theme.json
)
```

The command should report the released version and print the quickstart.

- [ ] Tag the verified release commit `v<version>` (for example, `v0.1.0`). Use that version’s entry in `CHANGELOG.md` for the release notes and add the verified platforms and install command.
