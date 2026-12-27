// Lightweight shim so three-render-objects / three-globe's optional WebGPU imports
// do not bundle the duplicate ~850 KB three/webgpu runtime into the WebGL globe chunk.
export {
  WebGLRenderer as WebGPURenderer,
  InstancedBufferAttribute as StorageInstancedBufferAttribute,
} from "three";
export const TSL: Record<string, never> = {};
