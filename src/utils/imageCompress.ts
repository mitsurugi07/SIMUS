export function compressSquareAvatar(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    if (!file.type.startsWith('image/')) {
      reject(new Error('Pilih file gambar (JPG, PNG, atau WebP).'));
      return;
    }

    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Gagal membaca file gambar.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('File gambar tidak dapat diproses.'));
      img.onload = () => {
        const attempts: Array<{ size: number; quality: number }> = [
          { size: 200, quality: 0.8 },
          { size: 170, quality: 0.72 },
          { size: 140, quality: 0.62 },
          { size: 120, quality: 0.52 },
        ];

        const srcMin = Math.min(img.width, img.height);
        const sx = Math.max(0, Math.round((img.width - srcMin) / 2));
        const sy = Math.max(0, Math.round((img.height - srcMin) / 2));

        let bestResult = '';
        for (const attempt of attempts) {
          const canvas = document.createElement('canvas');
          canvas.width = attempt.size;
          canvas.height = attempt.size;
          const ctx = canvas.getContext('2d');
          if (!ctx) continue;
          ctx.fillStyle = '#FFFFFF';
          ctx.fillRect(0, 0, canvas.width, canvas.height);
          ctx.drawImage(img, sx, sy, srcMin, srcMin, 0, 0, canvas.width, canvas.height);
          const candidate = canvas.toDataURL('image/jpeg', attempt.quality);
          bestResult = candidate;
          if (candidate.length <= 36000) {
            resolve(candidate);
            return;
          }
        }

        if (bestResult && bestResult.length <= 45000) {
          resolve(bestResult);
        } else {
          reject(new Error('Ukuran gambar terlalu besar. Gunakan foto lain atau link URL eksternal.'));
        }
      };
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
  });
}
