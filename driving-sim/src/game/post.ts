// Soft glare around lamps, headlights and hot reflections. Only used on High and Ultra.
import * as THREE from 'three/webgpu';
import { pass } from 'three/tsl';
import { bloom } from 'three/examples/jsm/tsl/display/BloomNode.js';
export class Post {
  private pipe: THREE.RenderPipeline; private glow: any;
  constructor(r: THREE.WebGPURenderer, scene: THREE.Scene, cam: THREE.Camera) { const p = pass(scene, cam, { samples: 4 }), c = p.getTextureNode(); this.glow = bloom(c, .1, .55, 1.1); this.pipe = new THREE.RenderPipeline(r); this.pipe.outputNode = c.add(this.glow); }
  /** night: 0 by day, 1 at night; lamps flare more against a dark street. */
  render(night: number) { this.glow.strength.value = .07 + .16 * night; this.pipe.render(); }
}
