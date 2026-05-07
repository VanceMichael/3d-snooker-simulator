import * as THREE from 'three'

export class SceneManager {
  constructor(container) {
    this.container = container
    
    // 核心 Three.js 组件
    this.scene = null
    this.camera = null
    this.renderer = null
    this.controls = null
    
    // 灯光
    this.lights = {}
    
    // 场景中的对象
    this.objects = new Map()
    
    // 相机视角状态
    this.currentCameraMode = 'overview'
    
    // 初始化
    this.init()
  }
  
  /**
   * 初始化 Three.js 场景
   */
  init() {
    // 创建场景
    this.createScene()
    
    // 创建控制器的基本结构（不带事件绑定）
    this.createControlsBase()
    
    // 创建相机
    this.createCamera()
    
    // 创建渲染器
    this.createRenderer()
    
    // 创建灯光
    this.createLights()
    
    // 绑定控制器事件（现在渲染器已创建）
    this.setupCameraControls()
    
    // 处理窗口大小变化
    window.addEventListener('resize', this.onWindowResize.bind(this))
  }
  
  /**
   * 创建场景
   */
  createScene() {
    this.scene = new THREE.Scene()
    this.scene.background = new THREE.Color(0x1a1a2e)
    
    // 添加雾效
    this.scene.fog = new THREE.Fog(0x1a1a2e, 10, 50)
  }
  
  /**
   * 创建控制器的基本结构（不带事件绑定）
   */
  createControlsBase() {
    this.controls = {
      enabled: true,
      target: new THREE.Vector3(0, 0, 0),
      enableDamping: true,
      dampingFactor: 0.05,
      minDistance: 5,
      maxDistance: 30,
      minPolarAngle: Math.PI / 6,
      maxPolarAngle: Math.PI / 2 - 0.1,
      
      // 内部状态
      _spherical: new THREE.Spherical(15, Math.PI / 4, 0),
      _position: new THREE.Vector3(),
      
      update: function() {
        this._position.setFromSpherical(this._spherical)
        this._position.add(this.target)
      }
    }
  }
  
  /**
   * 创建相机
   */
  createCamera() {
    const aspect = this.container.clientWidth / this.container.clientHeight
    
    this.camera = new THREE.PerspectiveCamera(
      45,
      aspect,
      0.1,
      1000
    )
    
    this.setCameraToOverview()
  }
  
  /**
   * 创建渲染器
   */
  createRenderer() {
    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: true
    })
    
    this.renderer.setSize(
      this.container.clientWidth,
      this.container.clientHeight
    )
    
    this.renderer.setPixelRatio(window.devicePixelRatio)
    
    // 启用阴影
    this.renderer.shadowMap.enabled = true
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap
    
    this.container.appendChild(this.renderer.domElement)
  }
  
  /**
   * 创建灯光系统
   */
  createLights() {
    // 环境光
    const ambientLight = new THREE.AmbientLight(0xffffff, 0.4)
    this.scene.add(ambientLight)
    this.lights.ambient = ambientLight
    
    // 主聚光灯
    const mainSpotLight = new THREE.SpotLight(0xffffff, 1.2)
    mainSpotLight.position.set(0, 15, 0)
    mainSpotLight.angle = Math.PI / 5
    mainSpotLight.penumbra = 0.3
    mainSpotLight.decay = 2
    mainSpotLight.distance = 50
    mainSpotLight.castShadow = true
    mainSpotLight.shadow.mapSize.width = 2048
    mainSpotLight.shadow.mapSize.height = 2048
    
    this.scene.add(mainSpotLight)
    this.lights.mainSpot = mainSpotLight
    
    // 辅助灯光
    const light1 = new THREE.PointLight(0xffffee, 0.5, 20)
    light1.position.set(-5, 8, -3)
    this.scene.add(light1)
    
    const light2 = new THREE.PointLight(0xffffee, 0.5, 20)
    light2.position.set(5, 8, -3)
    this.scene.add(light2)
    
    const light3 = new THREE.PointLight(0xffffee, 0.5, 20)
    light3.position.set(-5, 8, 3)
    this.scene.add(light3)
    
    const light4 = new THREE.PointLight(0xffffee, 0.5, 20)
    light4.position.set(5, 8, 3)
    this.scene.add(light4)
    
    this.lights.points = [light1, light2, light3, light4]
    
    // 方向光
    const directionalLight = new THREE.DirectionalLight(0xffffff, 0.3)
    directionalLight.position.set(5, 10, 5)
    this.scene.add(directionalLight)
    this.lights.directional = directionalLight
  }
  
  /**
   * 设置相机控制（绑定事件）
   */
  setupCameraControls() {
    if (!this.renderer || !this.renderer.domElement) return
    
    const canvas = this.renderer.domElement
    let isDragging = false
    let previousMousePosition = { x: 0, y: 0 }
    
    canvas.addEventListener('mousedown', (e) => {
      if (!this.controls || !this.controls.enabled) return
      isDragging = true
      previousMousePosition = { x: e.clientX, y: e.clientY }
    })
    
    canvas.addEventListener('mousemove', (e) => {
      if (!isDragging || !this.controls || !this.controls.enabled) return
      
      const deltaMove = {
        x: e.clientX - previousMousePosition.x,
        y: e.clientY - previousMousePosition.y
      }
      
      const rotationSpeed = 0.005
      this.controls._spherical.theta -= deltaMove.x * rotationSpeed
      this.controls._spherical.phi += deltaMove.y * rotationSpeed
      
      this.controls._spherical.phi = Math.max(
        this.controls.minPolarAngle,
        Math.min(this.controls.maxPolarAngle, this.controls._spherical.phi)
      )
      
      this.controls.update()
      
      if (this.camera) {
        this.camera.position.copy(this.controls._position)
        this.camera.lookAt(this.controls.target)
      }
      
      previousMousePosition = { x: e.clientX, y: e.clientY }
    })
    
    canvas.addEventListener('mouseup', () => {
      isDragging = false
    })
    
    canvas.addEventListener('mouseleave', () => {
      isDragging = false
    })
    
    // 滚轮缩放
    canvas.addEventListener('wheel', (e) => {
      if (!this.controls || !this.controls.enabled) return
      
      const zoomSpeed = 0.1
      this.controls._spherical.radius += e.deltaY * zoomSpeed
      
      this.controls._spherical.radius = Math.max(
        this.controls.minDistance,
        Math.min(this.controls.maxDistance, this.controls._spherical.radius)
      )
      
      this.controls.update()
      
      if (this.camera) {
        this.camera.position.copy(this.controls._position)
        this.camera.lookAt(this.controls.target)
      }
    })
  }
  
  /**
   * 设置相机到俯视视角
   */
  setCameraToOverview() {
    this.currentCameraMode = 'overview'
    
    if (this.controls) {
      this.controls._spherical.set(15, Math.PI / 4, 0)
      this.controls.update()
      
      if (this.camera) {
        this.camera.position.copy(this.controls._position)
        this.camera.lookAt(this.controls.target)
      }
    }
  }
  
  /**
   * 设置相机到球杆视角
   */
  setCameraToCueView(cueBallPosition, targetDirection) {
    this.currentCameraMode = 'cue'
    
    const distance = 3
    const height = 1.5
    
    const cameraPos = {
      x: cueBallPosition.x - targetDirection.x * distance,
      y: cueBallPosition.y + height,
      z: cueBallPosition.z - targetDirection.z * distance
    }
    
    if (this.camera) {
      this.camera.position.set(cameraPos.x, cameraPos.y, cameraPos.z)
      this.camera.lookAt(cueBallPosition.x, cueBallPosition.y, cueBallPosition.z)
    }
    
    if (this.controls) {
      this.controls.target.set(cueBallPosition.x, cueBallPosition.y, cueBallPosition.z)
    }
  }
  
  /**
   * 设置相机到俯视视角（正上方）
   */
  setCameraToTopView() {
    this.currentCameraMode = 'top'
    
    if (this.controls) {
      this.controls._spherical.set(12, 0.1, 0)
      this.controls.update()
      
      if (this.camera) {
        this.camera.position.copy(this.controls._position)
        this.camera.lookAt(this.controls.target)
      }
    }
  }
  
  /**
   * 切换相机视角
   */
  toggleCamera() {
    switch (this.currentCameraMode) {
      case 'overview':
        this.setCameraToTopView()
        break
      case 'top':
        this.setCameraToOverview()
        break
      case 'cue':
        this.setCameraToOverview()
        break
      default:
        this.setCameraToOverview()
    }
  }
  
  /**
   * 添加对象到场景
   */
  addObject(id, object) {
    this.objects.set(id, object)
    this.scene.add(object)
    return object
  }
  
  /**
   * 从场景移除对象
   */
  removeObject(id) {
    const object = this.objects.get(id)
    if (object) {
      this.scene.remove(object)
      
      if (object.geometry) object.geometry.dispose()
      if (object.material) {
        if (Array.isArray(object.material)) {
          object.material.forEach(m => m.dispose())
        } else {
          object.material.dispose()
        }
      }
      
      this.objects.delete(id)
    }
  }
  
  /**
   * 获取对象
   */
  getObject(id) {
    return this.objects.get(id)
  }
  
  /**
   * 渲染场景
   */
  render() {
    if (this.renderer && this.scene && this.camera) {
      this.renderer.render(this.scene, this.camera)
    }
  }
  
  /**
   * 窗口大小变化处理
   */
  onWindowResize() {
    if (this.camera && this.renderer) {
      this.camera.aspect = this.container.clientWidth / this.container.clientHeight
      this.camera.updateProjectionMatrix()
      this.renderer.setSize(
        this.container.clientWidth,
        this.container.clientHeight
      )
    }
  }
  
  /**
   * 射线检测
   */
  raycast(mouseX, mouseY, objects) {
    const raycaster = new THREE.Raycaster()
    const mouse = new THREE.Vector2()
    
    mouse.x = (mouseX / this.container.clientWidth) * 2 - 1
    mouse.y = -(mouseY / this.container.clientHeight) * 2 + 1
    
    raycaster.setFromCamera(mouse, this.camera)
    
    const intersects = raycaster.intersectObjects(objects, true)
    
    return intersects
  }
  
  /**
   * 启用/禁用控制器
   */
  setControlsEnabled(enabled) {
    if (this.controls) {
      this.controls.enabled = enabled
    }
  }
  
  /**
   * 清理资源
   */
  dispose() {
    window.removeEventListener('resize', this.onWindowResize.bind(this))
    
    this.objects.forEach((_, id) => {
      this.removeObject(id)
    })
    
    if (this.renderer) {
      this.renderer.dispose()
      if (this.renderer.domElement && this.container) {
        this.container.removeChild(this.renderer.domElement)
      }
    }
  }
}
