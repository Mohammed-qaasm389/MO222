export function compressLogo(file) {
  return new Promise((resolve, reject) => {
    if (!file || !file.type.startsWith('image/')) {
      reject(new Error('اختر صورة صالحة للشعار'))
      return
    }
    const image = new Image()
    const url = URL.createObjectURL(file)
    image.onload = () => {
      const maxSide = 800
      const scale = Math.min(1, maxSide / Math.max(image.width, image.height))
      const canvas = document.createElement('canvas')
      canvas.width = Math.max(1, Math.round(image.width * scale))
      canvas.height = Math.max(1, Math.round(image.height * scale))
      const context = canvas.getContext('2d')
      context.fillStyle = '#ffffff'
      context.fillRect(0, 0, canvas.width, canvas.height)
      context.drawImage(image, 0, 0, canvas.width, canvas.height)
      URL.revokeObjectURL(url)
      const qualities = [0.82, 0.68, 0.5, 0.35]
      const next = (index) => {
        canvas.toBlob(
          (blob) => {
            if (!blob) {
              reject(new Error('تعذر معالجة الشعار'))
              return
            }
            if (blob.size > 900 * 1024 && index < qualities.length - 1) {
              next(index + 1)
              return
            }
            if (blob.size > 1024 * 1024) {
              reject(new Error('مساحة التخزين ممتلئة. تعذر حفظ الشعار.'))
              return
            }
            resolve(blob)
          },
          'image/jpeg',
          qualities[index],
        )
      }
      next(0)
    }
    image.onerror = () => {
      URL.revokeObjectURL(url)
      reject(new Error('تعذر قراءة صورة الشعار'))
    }
    image.src = url
  })
}

export function blobToDataUrl(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result))
    reader.onerror = () => reject(new Error('تعذر قراءة الشعار'))
    reader.readAsDataURL(blob)
  })
}

export function dataUrlToBlob(dataUrl) {
  const match = String(dataUrl).match(/^data:(image\/[\w+.-]+);base64,(.+)$/)
  if (!match) throw new Error('صورة الشعار في الملف تالفة')
  const binary = atob(match[2])
  const bytes = new Uint8Array(binary.length)
  for (let index = 0; index < binary.length; index += 1) {
    bytes[index] = binary.charCodeAt(index)
  }
  return new Blob([bytes], { type: match[1] })
}
