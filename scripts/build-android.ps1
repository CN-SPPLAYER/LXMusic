<#
  一键出包脚本（Windows / PowerShell 5+）。

  为什么需要它：本机项目路径
    C:\Users\Administrator\Desktop\lx-lxwalnut-music-mobile-26.11.28
  太长，`react-native-reanimated` 的 CMake/ninja 阶段会在
    ninja: error: mkdir(src/main/reanimated/CMakeFiles/.../node_modules): No such file or directory
  失败（超过 Windows 260 字符上限）。

  所以这里把源码同步到短路径 E:\lxb 再交给 Gradle：
    * node_modules 常驻 E:\lxb，不参与同步 —— 增量构建靠它保持 C++ 缓存，这是快的根本
    * 只同步会改的源码目录，几秒钟完成
    * 编完把 APK 拷到 dist/

  用法：
    powershell -ExecutionPolicy Bypass -File scripts\build-android.ps1                # release
    powershell -ExecutionPolicy Bypass -File scripts\build-android.ps1 -BuildDebug     # debug
    powershell -ExecutionPolicy Bypass -File scripts\build-android.ps1 -Arch arm64-v8a
    powershell -ExecutionPolicy Bypass -File scripts\build-android.ps1 -FastBundle   # 测试包：不压缩 JS，打包更快
    powershell -ExecutionPolicy Bypass -File scripts\build-android.ps1 -SyncOnly       # 只同步

  注意：文件必须是 UTF-8 with BOM。Windows PowerShell 5.1 会按系统代码页读无 BOM 文件，
  中文注释被解成乱码后连引号都会错位，报一堆 "Unexpected token"。
#>
[CmdletBinding()]
param(
  [switch]$BuildDebug,
  [switch]$SyncOnly,
  [switch]$FastBundle,
  [string]$Arch = 'arm64-v8a',
  [string]$WorkDir = 'E:\lxb',
  [string]$GradleInitScript = 'E:\Gradle\lxm-build\local-repo.init.gradle'
)

$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$variant = if ($BuildDebug) { 'Debug' } else { 'Release' }

# 源码同步清单：改了这些目录/文件才需要重新同步。
$syncTargets = @(
  'src',
  'scripts',
  'publish',
  'android\app\src',
  'android\app\build.gradle',
  'android\app\proguard-rules.pro',
  'android\build.gradle',
  'android\settings.gradle',
  'android\gradle.properties',
  'android\keystore.properties',
  'index.js',
  'shim.js',
  'app.json',
  'package.json',
  'babel.config.js',
  'metro.config.js',
  'react-native.config.js',
  'tsconfig.json'
)

if (-not (Test-Path (Join-Path $WorkDir 'node_modules\react-native\package.json'))) {
  throw "工作目录 $WorkDir 还没有 node_modules。首次请先完整拷贝一次项目（含 node_modules）：`n  robocopy `"$root`" $WorkDir /E /MT:16 /XD `"$WorkDir\android\app\build`" `"$WorkDir\android\.gradle`" `"$WorkDir\.tmp`" `"$WorkDir\dist`" .cxx"
}

Write-Host "[build] 同步源码 -> $WorkDir" -ForegroundColor Cyan
foreach ($target in $syncTargets) {
  $source = Join-Path $root $target
  if (-not (Test-Path $source)) { continue }
  $destination = Join-Path $WorkDir $target

  if (Test-Path $source -PathType Container) {
    robocopy $source $destination /E /MT:8 /NFL /NDL /NJH /NJS /R:1 /W:1 | Out-Null
  } else {
    $parent = Split-Path -Parent $destination
    if (-not (Test-Path $parent)) { New-Item -ItemType Directory -Force -Path $parent | Out-Null }
    Copy-Item $source $destination -Force
  }
  # robocopy 用 0/1 表示成功，2+ 才是错误
  if ($LASTEXITCODE -ge 8) { throw "同步 $target 失败（robocopy exit=$LASTEXITCODE）" }
}
$global:LASTEXITCODE = 0

$patchScript = Join-Path $root 'scripts\patch-rn-bundle-cache.js'
if (Test-Path $patchScript) {
  & node $patchScript $WorkDir
  $global:LASTEXITCODE = 0
}

if ($SyncOnly) {
  Write-Host '[build] 已同步，未编译（-SyncOnly）' -ForegroundColor Green
  return
}

Write-Host "[build] 编译 $variant ($Arch)" -ForegroundColor Cyan
$gradleArgs = @(
  "assemble$variant",
  '--console=plain',
  "-PreactNativeArchitectures=$Arch"
)
if ($FastBundle -and -not $BuildDebug) {
  $gradleArgs += '-PfastBundle=1'
}
if (Test-Path $GradleInitScript) {
  $gradleArgs += @('--init-script', $GradleInitScript)
}
Push-Location (Join-Path $WorkDir 'android')
# Metro 打包这个体量的项目会超过 Node 默认 ~2GB 堆，直接 OOM（exit 134）。
# 给打包用的 Node 进程放宽堆上限；Gradle 自己仍用 gradle.properties 里的 JVM 参数。
$env:NODE_OPTIONS = '--max-old-space-size=4096'
try {
  # 用相对路径显式调用：环境里若设置了 NoDefaultCurrentDirectoryInExePath=1，
  # cmd 不会搜索当前目录，直接写 gradlew.bat 会报“不是内部或外部命令”。
  $commandLine = '.\gradlew.bat ' + ($gradleArgs -join ' ')
  & cmd /c $commandLine
  $exit = $LASTEXITCODE
} finally {
  Pop-Location
}
if ($exit -ne 0) { throw "Gradle 编译失败（exit=$exit）" }

$apkDir = Join-Path $WorkDir "android\app\build\outputs\apk\$($variant.ToLower())"
$apks = Get-ChildItem $apkDir -Filter *.apk -ErrorAction SilentlyContinue |
  Where-Object { $_.Name -like "*$Arch*" } |
  Sort-Object LastWriteTime -Descending
if (-not $apks) {
  $apks = Get-ChildItem $apkDir -Filter *.apk -ErrorAction SilentlyContinue | Sort-Object LastWriteTime -Descending
}
if (-not $apks) { throw "没有找到 APK：$apkDir" }

$distDir = Join-Path $root 'dist'
New-Item -ItemType Directory -Force -Path $distDir | Out-Null
foreach ($apk in $apks) {
  $destination = Join-Path $distDir $apk.Name
  Copy-Item $apk.FullName $destination -Force
  $sizeMb = [math]::Round($apk.Length / 1MB, 1)
  Write-Host "[build] 产出 dist\$($apk.Name)  ($sizeMb MB)" -ForegroundColor Green
}
