import sharp from 'sharp'

/**
 * Rend transparentes les zones photo d'un aperçu TemplatesBooth.
 * TemplatesBooth ne livre son PNG d'impression qu'à un membre connecté (jamais à un serveur) :
 * on le reconstruit donc à partir de l'aperçu (zones photo blanches) comparé à la vignette du modèle
 * (mêmes zones remplies par des photos d'exemple). Une zone blanche dans l'aperçu et occupée dans la
 * vignette est une zone photo. Le résultat est agrandi au format d'impression (grand côté 1800 px).
 * Renvoie null si aucune zone photo n'est trouvée.
 */
export async function detourer(apercu: Buffer, vignette: Buffer): Promise<{ png: Buffer; zones: number } | null> {
  const base = sharp(apercu).removeAlpha()
  const { width: W = 0, height: H = 0 } = await base.metadata()
  if (!W || !H || W * H > 6_000_000) return null
  const P = await base.clone().raw().toBuffer()
  const T = await sharp(vignette).removeAlpha().resize(W, H, { fit: 'fill' }).raw().toBuffer()

  const blanc = (D: Buffer, i: number, s: number) => D[i] >= s && D[i + 1] >= s && D[i + 2] >= s
  const N = W * H
  const vu = new Uint8Array(N)
  const alpha = new Uint8Array(N).fill(255)
  const pile = new Int32Array(N)
  let zones = 0

  for (let d = 0; d < N; d++) {
    if (vu[d] || !blanc(P, d * 3, 244)) continue
    let n = 0, fin = 0, occupes = 0
    pile[fin++] = d; vu[d] = 1
    const membres: number[] = []
    while (n < fin) {
      const p = pile[n++]
      membres.push(p)
      if (!blanc(T, p * 3, 235)) occupes++
      const x = p % W
      for (const q of [x > 0 ? p - 1 : -1, x < W - 1 ? p + 1 : -1, p - W, p + W]) {
        if (q < 0 || q >= N || vu[q] || !blanc(P, q * 3, 244)) continue
        vu[q] = 1; pile[fin++] = q
      }
    }
    const aire = membres.length
    if (aire < N * 0.015) continue
    const part = occupes / aire
    if (part >= 0.6) { for (const p of membres) alpha[p] = 0; zones++ }
    // Fond blanc qui touche les zones photo : on ne perce que là où la vignette montre une photo.
    else if (part >= 0.2) { for (const p of membres) if (!blanc(T, p * 3, 235)) alpha[p] = 0; zones++ }
  }
  if (!zones) return null

  // Liseré JPEG autour des zones : on élargit la transparence d'un pixel.
  const a2 = Uint8Array.from(alpha)
  for (let p = 0; p < N; p++) {
    if (alpha[p]) continue
    const x = p % W
    if (x > 0) a2[p - 1] = 0
    if (x < W - 1) a2[p + 1] = 0
    if (p >= W) a2[p - W] = 0
    if (p < N - W) a2[p + W] = 0
  }
  const rgba = Buffer.alloc(N * 4)
  for (let p = 0; p < N; p++) { rgba[p * 4] = P[p * 3]; rgba[p * 4 + 1] = P[p * 3 + 1]; rgba[p * 4 + 2] = P[p * 3 + 2]; rgba[p * 4 + 3] = a2[p] }
  const k = 1800 / Math.max(W, H)
  const png = await sharp(rgba, { raw: { width: W, height: H, channels: 4 } })
    .resize(Math.round(W * k), Math.round(H * k), { kernel: 'lanczos3' })
    .png({ compressionLevel: 9 }).toBuffer()
  return { png, zones }
}
