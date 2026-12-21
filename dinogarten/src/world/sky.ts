import * as THREE from 'three'

// A panorama on a sky sphere. It turns with the view but never comes closer as the player travels.
export function sky(background: THREE.Color): THREE.Mesh {
  const canvas = document.createElement('canvas')
  canvas.width = 4096
  canvas.height = 512
  const ctx = canvas.getContext('2d')!
  const gradient = ctx.createLinearGradient(0, 440, 0, 0)
  gradient.addColorStop(0, '#fff3cd')
  gradient.addColorStop(0.31, '#a4e8fb')
  gradient.addColorStop(1, '#52aff2')
  ctx.fillStyle = gradient
  ctx.fillRect(0, 0, 4096, 512)
  for (let i = 0; i < 24; i++) {
    const x = 82 + i * 171
    const y = 202 + Math.sin(i * 17) * 57
    ctx.save()
    ctx.translate(x, y)
    const scale = 0.7 + 0.27 * Math.sin(i * 5)
    ctx.scale(scale, scale)
    const cloud = ctx.createLinearGradient(0, -48, 0, 16)
    cloud.addColorStop(0, '#ffffffeb')
    cloud.addColorStop(1, '#fffef996')
    ctx.fillStyle = cloud
    ctx.beginPath()
    ctx.moveTo(-98, 0)
    ctx.bezierCurveTo(-97, -9, -81, -14, -59, -15)
    ctx.bezierCurveTo(-55, -35, -29, -38, -20, -35)
    ctx.bezierCurveTo(-4, -78, 38, -69, 47, -24)
    ctx.bezierCurveTo(68, -32, 75, -10, 78, -8)
    ctx.bezierCurveTo(118, -2, 87, 7, 38, 6)
    ctx.bezierCurveTo(-38, 10, -98, 6, -98, 0)
    ctx.fill()
    ctx.restore()
  }
  const map = new THREE.CanvasTexture(canvas)
  map.colorSpace = THREE.SRGBColorSpace
  map.wrapS = THREE.RepeatWrapping
  const material = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false,
    uniforms: { panorama: { value: map }, haze: { value: background } },
    vertexShader: `
      varying vec2 coords;
      void main(){
        coords = vec2(uv.x, (uv.y - 0.5) * 6.0 + 0.23);
        gl_Position = (projectionMatrix * vec4(mat3(viewMatrix) * position, 1.0)).xyww;
      }`,
    fragmentShader: `
      uniform sampler2D panorama;
      uniform vec3 haze;
      varying vec2 coords;
      void main(){
        float air = smoothstep(0.25, 0.68, haze.g);
        gl_FragColor = vec4(mix(haze, texture2D(panorama, coords).rgb, air), 1.0);
        #include <colorspace_fragment>
      }`
  })
  const dome = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 32), material)
  dome.frustumCulled = false
  dome.renderOrder = 2
  return dome
}
