import { GLTFLoader } from '../../vendor/three/examples/jsm/loaders/GLTFLoader.js';

export async function loadEmbeddedGlb(uri) {
  const delimiter = uri.indexOf(',');
  if (!uri.startsWith('data:') || delimiter < 0 || !uri.substring(0, delimiter).endsWith(';base64')) {
    throw new Error('Expected an inlined GLB data URL');
  }
  const binary = atob(uri.substring(delimiter + 1));
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  const { scene } = await new GLTFLoader().parseAsync(bytes.buffer, '');
  return scene;
}

// An independently loaded glTF scene owns its geometry, materials and image bitmaps.
export function disposeEmbeddedGlb(root, { closeBitmaps = true } = {}) {
  const geometries = new Set();
  const materials = new Set();
  root.removeFromParent();
  root.traverse((object) => {
    if (object.geometry) geometries.add(object.geometry);
    if (object.material) {
      for (const material of [object.material].flat()) materials.add(material);
    }
  });
  const textures = new Set();
  const bitmaps = new Set();
  for (const material of materials) {
    for (const value of Object.values(material)) if (value?.isTexture) textures.add(value);
    material.dispose();
  }
  for (const texture of textures) {
    const image = texture.source.data;
    if (closeBitmaps && typeof image?.close === 'function') bitmaps.add(image);
    texture.dispose();
  }
  for (const bitmap of bitmaps) bitmap.close();
  for (const geometry of geometries) geometry.dispose();
}
