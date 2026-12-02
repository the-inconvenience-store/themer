import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import metadata from '../package.json' with { type: 'json' }

const stage = join(import.meta.dir, '../.crust')

function platformPackage() {
  if (!existsSync(join(stage, 'root/package.json'))) {
    throw new Error('Run bun run build to stage the host packages first')
  }
  const platforms = readdirSync(stage).filter(
    (name) => name !== 'root' && existsSync(join(stage, name, 'package.json')),
  )
  const platform = platforms[0]
  if (platforms.length !== 1 || !platform) {
    throw new Error(
      'Package smoke requires a host-only build: bun run build --target host',
    )
  }
  return platform
}

function run(argv: string[], cwd: string, env: NodeJS.ProcessEnv) {
  const result = Bun.spawnSync(argv, {
    cwd,
    env,
    stdout: 'pipe',
    stderr: 'pipe',
  })
  if (result.exitCode !== 0)
    throw new Error(`${argv.join(' ')}: ${result.stderr.toString()}`)
  return result.stdout.toString()
}

const extraTargets = [
  ['aider', 'twilight.yml'],
  ['alacritty', 'twilight.toml'],
  ['atuin', 'twilight.toml'],
  ['bat', 'twilight.tmTheme'],
  ['btop', 'twilight.theme'],
  ['claude-code', 'twilight.json'],
  ['codex', 'twilight.tmTheme'],
  ['crush', 'twilight.json'],
  ['delta', 'twilight.tmTheme'],
  ['eza', 'twilight.yml'],
  ['fish', 'twilight.theme'],
  ['fzf', 'twilight.opts'],
  ['ghostty', 'twilight'],
  ['git', 'twilight.gitconfig'],
  ['glow', 'twilight.json'],
  ['helix', 'twilight.toml'],
  ['herdr', 'twilight.toml'],
  ['hermes', 'twilight.yaml'],
  ['iterm2', 'twilight.itermcolors'],
  ['jj', 'twilight.toml'],
  ['k9s', 'twilight.yaml'],
  ['lazydocker', 'twilight.yml'],
  ['lazygit', 'twilight.yml'],
  ['micro', 'twilight.micro'],
  ['nushell', 'twilight.nu'],
  ['nvim', 'twilight.lua'],
  ['opencode', 'twilight.json'],
  ['pi', 'twilight.json'],
  ['powerlevel10k', 'twilight.zsh'],
  ['powershell', 'twilight.ps1'],
  ['qwen-code', 'twilight.json'],
  ['starship', 'twilight.toml'],
  ['tmux', 'twilight.conf'],
  ['wezterm', 'twilight.toml'],
  ['vim', 'twilight.vim'],
  ['yazi', 'twilight.toml'],
  ['zed', 'twilight.json'],
  ['zellij', 'twilight.kdl'],
] as const

function verifyDiscovery(execute: (...args: string[]) => string) {
  const quickstart = execute('docs', 'quickstart')
  if (
    !quickstart.includes('themer docs install') ||
    quickstart.includes('preview/nvim/twilight.lua')
  )
    throw new Error('Quickstart must point to the separate installation guide')

  for (const [topic, title] of [
    ['import', '# Import an existing theme'],
    ['palette', '# Write a palette'],
    ['templates', '# Write a template'],
  ] as const) {
    if (
      !quickstart.includes(`themer docs ${topic}`) ||
      !execute('docs', topic).startsWith(title)
    )
      throw new Error(`Installed CLI is missing the offline ${topic} guide`)
  }
  const installGuide = execute('docs', 'install')
  for (const [target, artifact] of extraTargets) {
    if (!installGuide.includes(`preview/${target}/${artifact}`)) {
      throw new Error(`Install guide is missing ${target}/${artifact}`)
    }
  }
  const listed = execute('template', 'list')
  const targets = ['kitty', 'omp', ...extraTargets.map(([target]) => target)]
  for (const target of targets) {
    if (!listed.includes(`${target}\tbundled\t${target}`))
      throw new Error(`Installed CLI is missing the bundled ${target} template`)
  }
}

function verifyInstalled(
  install: string,
  work: string,
  env: NodeJS.ProcessEnv,
) {
  const launcher = join(install, 'node_modules', metadata.name, 'bin/themer.js')
  const execute = (...args: string[]) =>
    run(['node', launcher, ...args], work, env)
  verifyDiscovery(execute)

  execute('new', 'twilight')
  execute('template', 'get', 'kitty', '--out', './kitty.yaml')
  execute(
    'build',
    'twilight',
    '--target',
    './kitty.yaml',
    '--target',
    'omp',
    ...extraTargets.flatMap(([target]) => ['--target', target]),
    '--out',
    'preview',
    '--json',
  )
  const kitty = readFileSync(join(work, 'preview/kitty/twilight.conf'), 'utf8')
  const omp: unknown = JSON.parse(
    readFileSync(join(work, 'preview/omp/twilight.json'), 'utf8'),
  )
  if (
    !kitty.includes('cursor #C099E4\n') ||
    !omp ||
    typeof omp !== 'object' ||
    !('name' in omp) ||
    omp.name !== 'twilight'
  ) {
    throw new Error(
      'Installed CLI did not produce the expected Kitty and OMP themes',
    )
  }
  for (const [target, artifact] of extraTargets) {
    if (!readFileSync(join(work, 'preview', target, artifact), 'utf8').trim()) {
      throw new Error(`Installed CLI did not generate ${target}/${artifact}`)
    }
  }
  const bat = readFileSync(join(work, 'preview/bat/twilight.tmTheme'))
  const delta = readFileSync(join(work, 'preview/delta/twilight.tmTheme'))
  if (!bat.equals(delta))
    throw new Error('Bat and Delta must share one cache theme')
  verifyImportedAccent(execute, work)
}

function verifyImportedAccent(
  execute: (...args: string[]) => string,
  work: string,
) {
  execute(
    'import',
    './preview/kitty/twilight.conf',
    '--from',
    './kitty.yaml',
    '--name',
    'from-kitty',
  )
  execute('build', 'from-kitty', '--target', 'omp', '--out', 'roundtrip')
  const imported = readFileSync(
    join(work, 'roundtrip/omp/from-kitty.json'),
    'utf8',
  )
  if (!/"accent"\s*:\s*"#C099E4"/.test(imported))
    throw new Error(
      'Installed importer did not carry the Kitty cursor color into OMP',
    )
}

const platform = platformPackage()
const scratch = mkdtempSync(join(tmpdir(), 'themer-package-'))
try {
  const install = join(scratch, 'install')
  const work = join(scratch, 'work')
  const home = join(scratch, 'home')
  const env = {
    ...process.env,
    HOME: home,
    USERPROFILE: home,
    XDG_CONFIG_HOME: join(scratch, 'config'),
    npm_config_cache: join(scratch, 'npm-cache'),
  }
  for (const dir of [install, work, home]) mkdirSync(dir)
  writeFileSync(join(install, 'package.json'), '{"private":true}\n')
  const tarballs = [join(stage, platform), join(stage, 'root')].map((path) =>
    join(
      scratch,
      run(
        [
          'npm',
          'pack',
          '--offline',
          '--ignore-scripts',
          '--silent',
          '--pack-destination',
          scratch,
          path,
        ],
        install,
        env,
      ).trim(),
    ),
  )
  run(
    [
      'npm',
      'install',
      '--offline',
      '--ignore-scripts',
      '--no-audit',
      '--no-fund',
      '--no-package-lock',
      ...tarballs,
    ],
    install,
    env,
  )

  const version = run(
    ['npm', 'exec', '--offline', '--no', '--', 'themer', '--version'],
    install,
    env,
  )
  if (!version.includes(metadata.version))
    throw new Error('npm did not install the staged CLI version')
  verifyInstalled(install, work, env)

  const bin = join(
    install,
    'node_modules',
    `${metadata.name}-${platform}`,
    'bin',
  )
  const executable = readdirSync(bin).find((name) => name.startsWith('themer-'))
  if (!executable) throw new Error('Platform package is missing its executable')
  const standalone = run([join(bin, executable), 'docs', 'quickstart'], work, {
    ...env,
    PATH: '',
  })
  if (!standalone.includes('# Themer quickstart'))
    throw new Error('Standalone executable did not expose its docs')
  process.stdout.write(
    `Package smoke passed for ${platform}: offline npm install, launcher, bundled assets, and standalone binary.\n`,
  )
} finally {
  rmSync(scratch, { recursive: true, force: true })
}
