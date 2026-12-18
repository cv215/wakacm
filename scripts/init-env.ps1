# Cree le fichier .env avec des secrets aleatoires (Windows PowerShell). N'ecrase jamais un fichier existant.
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$target = Join-Path $root '.env'

if (Test-Path $target) {
    Write-Host "Le fichier .env existe deja : rien n'a ete modifie."
    exit 0
}

function New-Secret([int]$length) {
    $alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_'
    $bytes = New-Object byte[] $length
    $rng = [System.Security.Cryptography.RandomNumberGenerator]::Create()
    $rng.GetBytes($bytes)
    $rng.Dispose()
    return -join ($bytes | ForEach-Object { $alphabet[$_ % 64] })
}

do {
    $secure = Read-Host 'Mot de passe initial du Super Administrateur' -AsSecureString
    $password = [System.Net.NetworkCredential]::new('', $secure).Password
    $valid = $password -match '^[A-Za-z0-9._@%+=:,-]{10,72}$' -and $password -match '[A-Za-z]' -and $password -match '[0-9]'
    if (-not $valid) {
        Write-Host '10 a 72 caracteres, avec une lettre et un chiffre. Symboles acceptes : . _ @ % + = : , -'
    }
} until ($valid)

$values = @{
    'WAKACM_SUPERADMIN_INITIAL_PASSWORD' = $password
    'WAKACM_JWT_SECRET'                  = New-Secret 48
    'WAKACM_DB_PASSWORD'                 = New-Secret 24
    'MYSQL_ROOT_PASSWORD'                = New-Secret 24
}

$utf8 = New-Object System.Text.UTF8Encoding $false
$lines = [System.IO.File]::ReadAllLines((Join-Path $root '.env.example'), $utf8) | ForEach-Object {
    $key = ($_ -split '=', 2)[0]
    if ($values.ContainsKey($key)) { "$key=$($values[$key])" } else { $_ }
}
[System.IO.File]::WriteAllLines($target, [string[]]$lines, $utf8)
Write-Host 'Fichier .env cree. Conservez-le en lieu sur et ne le publiez jamais.'
