// Serves the board images that src/data/board-images.ts downloaded from the
// latest hardware release, at /hardware-assets/<release file name>.
import type { APIRoute } from 'astro'
import { boardImages } from '../../data/board-images'

export function getStaticPaths() {
  return Object.values(boardImages).map((image) => ({ params: { file: image!.name }, props: { image } }))
}

export const GET: APIRoute = ({ props }) => {
  const { image } = props as { image: NonNullable<(typeof boardImages)['iso']> }
  return new Response(new Uint8Array(image.bytes), { headers: { 'Content-Type': image.type } })
}
