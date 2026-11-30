/** Achica una foto en el navegador antes de subirla: lado mayor de `maximo` px, recortada al centro en cuadrado,
 *  en webp (o jpeg si el navegador no sabe webp). Así una foto de celular de 4 MB queda en ~15 KB. */
export async function prepararFoto(archivo: File, maximo = 320): Promise<string> {
  if (!archivo.type.startsWith('image/')) throw new Error('Elige una imagen (foto del producto).')
  const url = URL.createObjectURL(archivo)
  try {
    const img = await cargar(url)
    const lado = Math.min(img.width, img.height)
    const destino = Math.min(maximo, lado)
    const lienzo = document.createElement('canvas')
    lienzo.width = destino
    lienzo.height = destino
    const ctx = lienzo.getContext('2d')!
    ctx.fillStyle = '#fff' // fondo blanco para PNG con transparencia
    ctx.fillRect(0, 0, destino, destino)
    ctx.drawImage(img, (img.width - lado) / 2, (img.height - lado) / 2, lado, lado, 0, 0, destino, destino)
    const webp = lienzo.toDataURL('image/webp', 0.82)
    return webp.startsWith('data:image/webp') ? webp : lienzo.toDataURL('image/jpeg', 0.85)
  } finally {
    URL.revokeObjectURL(url)
  }
}

function cargar(url: string): Promise<HTMLImageElement> {
  return new Promise((resolver, rechazar) => {
    const img = new Image()
    img.onload = () => resolver(img)
    img.onerror = () => rechazar(new Error('No se pudo leer esa imagen.'))
    img.src = url
  })
}
