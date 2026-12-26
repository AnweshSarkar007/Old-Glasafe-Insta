param(
  [string]$OutputDirectory = (Join-Path $env:LOCALAPPDATA 'GlasafeOps\creator-db-backups')
)

$ErrorActionPreference = 'Stop'

function Escape-PgPassField([string]$Value) {
  if ($Value.Contains("`r") -or $Value.Contains("`n")) {
    throw 'Connection credentials contain a newline and cannot be written to a pgpass file.'
  }
  return $Value.Replace('\', '\\').Replace(':', '\:')
}

function Read-DotEnv([string]$Path) {
  $Values = @{}
  foreach ($Line in [System.IO.File]::ReadAllLines($Path)) {
    if ($Line -match '^\s*([^#=\s]+)\s*=(.*)$') {
      $Value = $Matches[2].Trim()
      if ($Value.Length -ge 2 -and (($Value[0] -eq '"' -and $Value[-1] -eq '"') -or ($Value[0] -eq "'" -and $Value[-1] -eq "'"))) {
        $Value = $Value.Substring(1, $Value.Length - 2)
      }
      $Values[$Matches[1]] = $Value
    }
  }
  return $Values
}

$RepoRoot = (Resolve-Path (Join-Path $PSScriptRoot '..\..')).Path
$EnvPath = Join-Path $RepoRoot '.env'
if (-not (Test-Path -LiteralPath $EnvPath -PathType Leaf)) { throw 'Project .env file not found.' }

$EnvValues = Read-DotEnv $EnvPath
$ProjectRef = ([uri]$EnvValues['SUPABASE_URL']).Host.Split('.')[0]
if ($ProjectRef -ne 'srilfkxmkbpjkyryunvm') { throw 'Configured Supabase project is not GLASAFE; refusing to back up another project.' }

$DatabaseUri = [uri]$EnvValues['DATABASE_URL']
$EscapedUserInfo = $DatabaseUri.GetComponents([System.UriComponents]::UserInfo, [System.UriFormat]::UriEscaped)
$CredentialSeparator = $EscapedUserInfo.IndexOf(':')
if ($CredentialSeparator -lt 1) { throw 'DATABASE_URL has no user/password credentials.' }
$DatabaseUser = [uri]::UnescapeDataString($EscapedUserInfo.Substring(0, $CredentialSeparator))
$DatabasePassword = [uri]::UnescapeDataString($EscapedUserInfo.Substring($CredentialSeparator + 1))
if ($EscapedUserInfo -notlike "*$ProjectRef*") { throw 'DATABASE_URL identity does not match the GLASAFE project reference.' }
$DatabaseName = $DatabaseUri.AbsolutePath.Trim('/')
if (-not $DatabaseName) { $DatabaseName = 'postgres' }

$PgDumpPath = Join-Path $env:ProgramFiles 'PostgreSQL\17\bin\pg_dump.exe'
if (-not (Test-Path -LiteralPath $PgDumpPath -PathType Leaf)) { throw 'PostgreSQL 17 pg_dump.exe is unavailable.' }

if (-not [System.IO.Path]::IsPathRooted($OutputDirectory)) { throw 'Backup output directory must be an absolute path.' }
$ResolvedOutputDirectory = [System.IO.Path]::GetFullPath($OutputDirectory)
New-Item -ItemType Directory -Path $ResolvedOutputDirectory -Force | Out-Null

$Acl = Get-Acl -LiteralPath $ResolvedOutputDirectory
$CurrentSid = [System.Security.Principal.WindowsIdentity]::GetCurrent().User
$SystemSid = [System.Security.Principal.SecurityIdentifier]::new('S-1-5-18')
$AccessRules = @($Acl.Access)
$ExpectedSids = @($CurrentSid.Value, $SystemSid.Value)
$AclIsRestricted = $Acl.AreAccessRulesProtected -and $AccessRules.Count -eq 2 -and
  @($AccessRules | Where-Object {
    $_.AccessControlType -ne [System.Security.AccessControl.AccessControlType]::Allow -or
    $_.FileSystemRights -ne [System.Security.AccessControl.FileSystemRights]::FullControl -or
    $_.IsInherited -or $_.IdentityReference.Value -notin $ExpectedSids
  }).Count -eq 0 -and @($AccessRules | ForEach-Object { $_.IdentityReference.Value } | Sort-Object -Unique).Count -eq 2
if (-not $AclIsRestricted) {
  $IcaclsPath = Join-Path $env:SystemRoot 'System32\icacls.exe'
  & $IcaclsPath $ResolvedOutputDirectory '/inheritance:r' '/grant:r' "*$($CurrentSid.Value):(OI)(CI)F" "*$($SystemSid.Value):(OI)(CI)F" | Out-Null
  if ($LASTEXITCODE -ne 0) { throw 'Could not restrict the backup directory to the current user and SYSTEM.' }
}

$Timestamp = [DateTime]::UtcNow.ToString('yyyyMMdd-HHmmssZ')
$BackupPath = Join-Path $ResolvedOutputDirectory "glasafe-ops-main-$Timestamp.dump"
$PartialPath = "$BackupPath.partial"
$PassFilePath = Join-Path $ResolvedOutputDirectory ('.pgpass-' + [guid]::NewGuid().ToString('N'))
$PassFileLine = "$(Escape-PgPassField $DatabaseUri.Host):$($DatabaseUri.Port):$(Escape-PgPassField $DatabaseName):$(Escape-PgPassField $DatabaseUser):$(Escape-PgPassField $DatabasePassword)"

try {
  [System.IO.File]::WriteAllText($PassFilePath, $PassFileLine, [System.Text.UTF8Encoding]::new($false))
  $env:PGPASSFILE = $PassFilePath
  $env:PGSSLMODE = 'require'

  & $PgDumpPath --no-password --format=custom --no-owner --no-acl --file $PartialPath `
    --host $DatabaseUri.Host --port ([string]$DatabaseUri.Port) --username $DatabaseUser --dbname $DatabaseName
  if ($LASTEXITCODE -ne 0) { throw "pg_dump failed with exit code $LASTEXITCODE." }
  if (-not (Test-Path -LiteralPath $PartialPath -PathType Leaf)) { throw 'pg_dump completed without creating an archive.' }

  [System.IO.File]::Move($PartialPath, $BackupPath)
  $BackupFile = Get-Item -LiteralPath $BackupPath
  $Sha256 = (Get-FileHash -LiteralPath $BackupPath -Algorithm SHA256).Hash
  [pscustomobject]@{
    project_ref = $ProjectRef
    backup_path = $BackupPath
    bytes = $BackupFile.Length
    sha256 = $Sha256
    archive_format = 'PostgreSQL custom archive'
    storage_objects_included = $false
  } | ConvertTo-Json -Compress
}
finally {
  if (Test-Path -LiteralPath $PassFilePath -PathType Leaf) { [System.IO.File]::Delete($PassFilePath) }
  if (Test-Path -LiteralPath $PartialPath -PathType Leaf) { [System.IO.File]::Delete($PartialPath) }
  Remove-Item Env:PGPASSFILE -ErrorAction SilentlyContinue
  Remove-Item Env:PGSSLMODE -ErrorAction SilentlyContinue
  $DatabasePassword = $null
  $PassFileLine = $null
}
