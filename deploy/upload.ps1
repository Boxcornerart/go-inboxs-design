# Packs the website and uploads it to an EC2 server over SSH.
# Each upload gets its own release folder; "current" then points at the new one.
# It does not install Nginx or change its settings.
param(
    [string]$HostName,
    [string]$User = 'ubuntu',      # Amazon Linux: ec2-user
    [string]$KeyPath,
    [switch]$PackageOnly           # Pack and list the files without connecting
)
$ErrorActionPreference = 'Stop'

$root = Split-Path $PSScriptRoot -Parent
$release = Get-Date -Format 'yyyyMMdd-HHmmss'
$name = "go-inboxs-$release.tgz"
$archive = Join-Path $env:TEMP $name
$tar = Join-Path $env:SystemRoot 'System32\tar.exe'

# Only public website files; .claude and deploy are left out.
$items = @(Get-ChildItem $root -File |
    Where-Object { $_.Extension -in '.html', '.js', '.css', '.txt', '.xml' } |
    ForEach-Object { $_.Name }) + 'assets' + 'vendor'

try {
    & $tar -czf $archive -C $root @items
    if ($LASTEXITCODE -ne 0) { throw 'Packing failed.' }

    if ($PackageOnly) {
        & $tar -tzf $archive
        return
    }
    if (-not $HostName -or -not $KeyPath) { throw 'Give -HostName and -KeyPath.' }

    $target = "$User@$HostName"
    scp -i $KeyPath $archive "${target}:/tmp/$name"
    if ($LASTEXITCODE -ne 0) { throw 'Upload failed.' }

    $base = '/var/www/go-inboxs'
    $dir = "$base/releases/$release"
    $remote = @(
        "sudo mkdir -p $dir"
        "sudo tar -xzf /tmp/$name -C $dir --no-same-owner"
        "sudo chmod -R a+rX $base"
        "sudo ln -sfn $dir $base/current"
        "rm /tmp/$name"
    ) -join ' && '
    ssh -i $KeyPath $target $remote
    if ($LASTEXITCODE -ne 0) { throw 'Installing the release on the server failed.' }

    Write-Host "Done: release $release is now current on $HostName"
}
finally {
    if (Test-Path $archive) { Remove-Item $archive }
}
