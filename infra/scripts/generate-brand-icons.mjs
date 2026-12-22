import { execFileSync } from 'node:child_process';
import path from 'node:path';

const root = process.cwd();

function psEscape(value) {
  return value.replace(/'/g, "''");
}

function makeIcon(size, outFile, fontScale = 0.55) {
  const outPath = path.resolve(root, outFile);
  const script = [
    'Add-Type -AssemblyName System.Drawing',
    `$size = ${size}`,
    '$bmp = New-Object System.Drawing.Bitmap($size, $size)',
    '$g = [System.Drawing.Graphics]::FromImage($bmp)',
    '$g.Clear([System.Drawing.Color]::White)',
    '$g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias',
    '$g.TextRenderingHint = [System.Drawing.Text.TextRenderingHint]::AntiAliasGridFit',
    `$fontSize = [single]($size * ${fontScale})`,
    "$font = New-Object System.Drawing.Font('Arial', $fontSize, [System.Drawing.FontStyle]::Bold, [System.Drawing.GraphicsUnit]::Pixel)",
    '$brush = [System.Drawing.Brushes]::Black',
    '$format = New-Object System.Drawing.StringFormat',
    '$format.Alignment = [System.Drawing.StringAlignment]::Center',
    '$format.LineAlignment = [System.Drawing.StringAlignment]::Center',
    '$rect = New-Object System.Drawing.RectangleF(0, 0, $size, $size)',
    "$g.DrawString('M', $font, $brush, $rect, $format)",
    `$bmp.Save('${psEscape(outPath)}', [System.Drawing.Imaging.ImageFormat]::Png)`,
    '$g.Dispose(); $bmp.Dispose(); $font.Dispose(); $format.Dispose()',
    "Write-Output 'ok'",
  ].join('\n');

  execFileSync('powershell', ['-NoProfile', '-Command', script], { stdio: 'inherit' });
  process.stdout.write(`wrote ${outFile}\n`);
}

makeIcon(192, 'public/icon-192.png');
makeIcon(512, 'public/icon-512.png');
makeIcon(180, 'public/apple-touch-icon.png');
makeIcon(180, 'public/apple-touch-icon-precomposed.png');
