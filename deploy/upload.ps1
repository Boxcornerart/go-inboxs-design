# Manual deploy, for when GitHub Actions is not available. A push to main
# normally deploys by itself (.github/workflows/deploy.yml).
# Packs the website, uploads it to the EC2 server over SSH and releases it as a
# Docker container. deploy/release.sh does the server part: it tests the new
# image first, so a broken build does not replace the live site.
param(
    [string]$HostName,
    [string]$User = 'ubuntu',
    [string]$KeyPath,
    [switch]$PackageOnly           # Pack and list the files without connecting
)
$ErrorActionPreference = 'Stop'

$root = Split-Path $PSScriptRoot -Parent
$release = Get-Date -Format 'yyyyMMdd-HHmmss'
$name = "go-inboxs-$release"
$archive = Join-Path $env:TEMP "$name.tgz"
$tar = Join-Path $env:SystemRoot 'System32\tar.exe'

# Public website files plus what the Docker build needs.
$items = @(Get-ChildItem $root -File |
    Where-Object { $_.Extension -in '.html', '.js', '.css', '.txt', '.xml' } |
    ForEach-Object { $_.Name })
$items += 'assets', 'vendor', 'Dockerfile', '.dockerignore', 'deploy/container.conf', 'deploy/release.sh'

try {
    & $tar -czf $archive -C $root @items
    if ($LASTEXITCODE -ne 0) { throw 'Packing failed.' }

    if ($PackageOnly) {
        & $tar -tzf $archive
        return
    }
    if (-not $HostName -or -not $KeyPath) { throw 'Give -HostName and -KeyPath.' }

    $target = "$User@$HostName"
    scp -i $KeyPath $archive "${target}:/tmp/$name.tgz"
    if ($LASTEXITCODE -ne 0) { throw 'Upload failed.' }

    $remote = "mkdir /tmp/$name && tar -xzf /tmp/$name.tgz -C /tmp/$name && sudo sh /tmp/$name/deploy/release.sh /tmp/$name manual; " +
        "code=`$?; rm -rf /tmp/$name /tmp/$name.tgz; exit `$code"
    ssh -i $KeyPath $target $remote
    if ($LASTEXITCODE -ne 0) { throw 'The release failed. See the messages above.' }

    Write-Host "Done: release $release is live on $HostName"
}
finally {
    if (Test-Path $archive) { Remove-Item $archive }
}
