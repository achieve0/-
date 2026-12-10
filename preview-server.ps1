$root = $PSScriptRoot
$listener = [System.Net.Sockets.TcpListener]::new([System.Net.IPAddress]::Loopback, 8123)
$listener.Start()

while ($listener.IsListening) {
  $client = $listener.AcceptTcpClient()
  $stream = $client.GetStream()
  $reader = [System.IO.StreamReader]::new($stream)
  $requestLine = $reader.ReadLine()
  while (($line = $reader.ReadLine()) -and $line -ne '') {}
  $relativePath = (($requestLine -split [char]32)[1]).TrimStart([char]47)
  $relativePath = $relativePath.Split('?')[0]
  if ([string]::IsNullOrWhiteSpace($relativePath)) { $relativePath = "index.html" }
  $filePath = Join-Path $root $relativePath

  if (Test-Path -LiteralPath $filePath -PathType Leaf) {
    $bytes = [System.IO.File]::ReadAllBytes($filePath)
    $extension = [System.IO.Path]::GetExtension($filePath).ToLowerInvariant()
    $contentType = switch ($extension) {
      ".html" { "text/html; charset=utf-8" }
      ".css" { "text/css; charset=utf-8" }
      ".js" { "text/javascript; charset=utf-8" }
      default { "application/octet-stream" }
    }
    $header = "HTTP/1.1 200 OK`r`nContent-Type: $contentType`r`nContent-Length: $($bytes.Length)`r`nConnection: close`r`n`r`n"
    $headerBytes = [System.Text.Encoding]::ASCII.GetBytes($header)
    $stream.Write($headerBytes, 0, $headerBytes.Length)
    $stream.Write($bytes, 0, $bytes.Length)
  } else {
    $headerBytes = [System.Text.Encoding]::ASCII.GetBytes("HTTP/1.1 404 Not Found`r`nContent-Length: 0`r`nConnection: close`r`n`r`n")
    $stream.Write($headerBytes, 0, $headerBytes.Length)
  }
  $stream.Close()
  $client.Close()
}
