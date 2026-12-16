const p=require('node:path'), fs=require('node:fs'),cp=require('node:child_process');
const dir=p.join(__dirname,'../assets');fs.mkdirSync(dir,{recursive:true});
const ps=`Add-Type -AssemblyName System.Drawing
$b=New-Object Drawing.Bitmap 256,256
$g=[Drawing.Graphics]::FromImage($b)
$g.SmoothingMode='AntiAlias'
$green=New-Object Drawing.SolidBrush ([Drawing.ColorTranslator]::FromHtml('#087562'))
$cream=New-Object Drawing.SolidBrush ([Drawing.ColorTranslator]::FromHtml('#FAFDFA'))
$gold=New-Object Drawing.SolidBrush ([Drawing.ColorTranslator]::FromHtml('#FFD28B'))
$path=New-Object Drawing.Drawing2D.GraphicsPath
$path.AddArc(2,2,104,104,180,90)
$path.AddArc(150,2,104,104,270,90)
$path.AddArc(150,150,104,104,0,90)
$path.AddArc(2,150,104,104,90,90)
$path.CloseFigure()
$g.FillPath($green,$path)
$g.FillEllipse($cream,43,50,164,164)
$g.FillEllipse($green,90,24,136,144)
$g.FillPolygon($gold,[Drawing.Point[]]@('167,41','178,74','210,85','178,96','167,129','156,96','124,85','156,74'))
$g.Dispose()
$b.Save((Join-Path $pwd 'icon.png'),[Drawing.Imaging.ImageFormat]::Png)
$b.Dispose()`;
cp.execFileSync('powershell.exe',['-NoProfile','-NonInteractive','-Command',ps],{cwd:dir,windowsHide:true,stdio:'inherit'});
