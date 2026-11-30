# Firma digital de Lienzo

Firmar el instalador hace que Windows muestre **«Editor: tu nombre»** en lugar de «Editor desconocido» y reduce mucho los falsos positivos de los antivirus. La compilación ya está preparada: en cuanto tengas un certificado, `Crear instalador.bat` y `Crear ejecutable.bat` firman todo automáticamente.

- **Instalador:** se firman `Lienzo.exe`, el desinstalador y el propio `Lienzo-Setup-x.x.x.exe`.
- **Portable:** se firma `Lienzo.exe`.

Todas las firmas llevan **sello de tiempo**, así que siguen siendo válidas aunque el certificado caduque después.

Sin certificado, Lienzo se compila igual que siempre, sin firmar.

---

## 1. Conseguir un certificado de firma de código

Desde 2023, los certificados de firma de código ya no se entregan como un archivo: vienen **en un token USB o en la nube**, para que nadie pueda copiarlos. Las opciones más prácticas para un proyecto personal o de código abierto son:

| Opción | Precio aproximado* | Cómo se usa con Lienzo |
|---|---|---|
| **Certum «Open Source Code Signing»** (para proyectos de código abierto como este) | desde unos 30–70 € al año | Con la app **SimplySign Desktop** el certificado aparece en Windows → `"tipo": "almacen"` |
| **Certificado OV** de Certum, Sectigo, SSL.com… (para un negocio) | 60–300 USD al año | Token USB o nube; el certificado aparece en Windows → `"tipo": "almacen"` |
| **Firma en la nube de Microsoft** (Azure Trusted Signing / Artifact Signing) | unos 10 USD al mes | `"tipo": "azure"` (revisa si está disponible para tu país y para personas) |

\* Precios orientativos: compruébalos en la web de cada proveedor antes de comprar.

Todas piden **verificar tu identidad** (documento de identidad y, a veces, una videollamada). El certificado sale a nombre de la persona o empresa verificada, y ese es el nombre que verá la gente.

> Aunque el instalador esté firmado, Windows SmartScreen tarda un tiempo en darle «reputación» a un editor nuevo; durante las primeras descargas aún puede aparecer el aviso. La firma hace que esa reputación se acumule a tu nombre y no se pierda en cada versión.

---

## 2. Configurarlo

Copia `firma.ejemplo.json` como **`firma.json`** (en la raíz del proyecto) y deja solo una de las opciones. `firma.json` está en `.gitignore`: **nunca se sube a GitHub** y **nunca debe llevar contraseñas**.

### Certificado en Windows (token USB, SimplySign o un .pfx importado)

1. Conecta el token o abre SimplySign Desktop e inicia sesión.
2. Busca la huella del certificado en PowerShell:
   ```powershell
   Get-ChildItem Cert:\CurrentUser\My -CodeSigningCert | Format-List Subject, Thumbprint, NotAfter
   ```
3. Crea `firma.json`:
   ```json
   {
     "tipo": "almacen",
     "huella": "PEGA_AQUI_EL_THUMBPRINT",
     "editor": "Tu nombre tal como aparece en el certificado"
   }
   ```

Al compilar, el token puede pedirte su PIN en una ventana: escríbelo tú.

### Archivo .pfx (certificados antiguos o de prueba)

```json
{ "tipo": "pfx", "archivo": "C:/ruta/a/certificado.pfx", "editor": "Tu nombre" }
```

La contraseña se pasa solo como variable de entorno, en la misma ventana donde compilas:

```powershell
$p = Read-Host "Contraseña del certificado" -AsSecureString
$env:CSC_KEY_PASSWORD = [Runtime.InteropServices.Marshal]::PtrToStringAuto([Runtime.InteropServices.Marshal]::SecureStringToBSTR($p))
```

(Así no queda escrita en ningún archivo ni en el historial; desaparece al cerrar la ventana.)

### Firma en la nube de Microsoft (Azure)

```json
{
  "tipo": "azure",
  "endpoint": "https://eus.codesigning.azure.net",
  "cuenta": "nombre-de-tu-cuenta-de-firma",
  "perfil": "nombre-de-tu-perfil-de-certificado",
  "editor": "Tu nombre tal como aparece en el certificado"
}
```

Y define las credenciales de la aplicación de Azure como variables de entorno: `AZURE_TENANT_ID`, `AZURE_CLIENT_ID` y `AZURE_CLIENT_SECRET`. La versión portable no se firma con Azure desde `Crear ejecutable.bat`; el instalador sí.

---

## 3. Compilar y comprobar

Ejecuta `Crear instalador.bat` (o `npm run instalador`). Al empezar indica cómo se va a firmar, por ejemplo:

```
  Lienzo 0.2.0: firmado con el certificado de Windows de huella 1A2B3C4D…
```

Si configuraste la firma y algo falla, la compilación **se detiene** en vez de generar un instalador sin firmar.

Para comprobar la firma:

```powershell
Get-AuthenticodeSignature .\dist-instalador\Lienzo-Setup-0.2.0.exe | Format-List Status, SignerCertificate, TimeStamperCertificate
```

`Status` debe ser **Valid**. También puedes verlo con clic derecho en el archivo › **Propiedades** › pestaña **Firmas digitales**.
