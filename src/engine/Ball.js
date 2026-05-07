import * as THREE from 'three'
import { SNOOKER_CONSTANTS, BALL_POSITIONS } from './SnookerTable'

export class Ball {
  constructor(type, sceneManager, physicsEngine, initialPosition = null) {
    this.type = type // 'cue', 'red', 'yellow', 'green', 'brown', 'blue', 'pink', 'black'
    this.sceneManager = sceneManager
    this.physicsEngine = physicsEngine
    
    // 球的属性
    this.radius = SNOOKER_CONSTANTS.BALL_RADIUS
    this.mass = SNOOKER_CONSTANTS.BALL_MASS
    
    // 获取颜色和分数
    this.color = this.getColorByType()
    this.score = this.getScoreByType()
    
    // 初始位置
    this.initialPosition = initialPosition || this.getDefaultPosition()
    
    // Three.js 对象
    this.mesh = null
    this.highlightMesh = null
    
    // 物理体ID
    this.physicsId = `ball_${type}_${Date.now()}`
    
    // 状态
    this.isPocketed = false
    this.isActive = true
    
    // 创建球
    this.create()
  }
  
  /**
   * 根据球的类型获取颜色
   */
  getColorByType() {
    const colors = SNOOKER_CONSTANTS.COLORS
    switch (this.type) {
      case 'cue': return colors.WHITE
      case 'red': return colors.RED
      case 'yellow': return colors.YELLOW
      case 'green': return colors.GREEN
      case 'brown': return colors.BROWN
      case 'blue': return colors.BLUE
      case 'pink': return colors.PINK
      case 'black': return colors.BLACK
      default: return colors.WHITE
    }
  }
  
  /**
   * 根据球的类型获取分数
   */
  getScoreByType() {
    return SNOOKER_CONSTANTS.BALL_SCORES[this.type] || 0
  }
  
  /**
   * 获取默认位置
   */
  getDefaultPosition() {
    if (this.type === 'red') {
      // 红球使用默认位置，实际会在创建时指定
      return { x: 0, y: this.radius, z: 0 }
    }
    const pos = BALL_POSITIONS[this.type]
    if (pos) {
      return { x: pos.x, y: this.radius, z: pos.z }
    }
    return { x: 0, y: this.radius, z: 0 }
  }
  
  /**
   * 创建球的3D模型和物理体
   */
  create() {
    // 创建视觉模型
    this.createMesh()
    
    // 创建物理体
    this.createPhysicsBody()
    
    // 创建高亮效果（用于显示当前目标球）
    this.createHighlight()
  }
  
  /**
   * 创建球的视觉模型
   */
  createMesh() {
    const geometry = new THREE.SphereGeometry(this.radius, 64, 64)
    
    // 创建材质
    let material
    if (this.type === 'cue') {
      // 母球：纯白色，高光材质
      material = new THREE.MeshPhysicalMaterial({
        color: this.color,
        roughness: 0.1,
        metalness: 0.0,
        clearcoat: 0.8,
        clearcoatRoughness: 0.1
      })
    } else if (this.type === 'red') {
      // 红球：纯色
      material = new THREE.MeshPhysicalMaterial({
        color: this.color,
        roughness: 0.15,
        metalness: 0.0,
        clearcoat: 0.5,
        clearcoatRoughness: 0.1
      })
    } else {
      // 彩球：带有数字标记
      material = this.createColoredBallMaterial()
    }
    
    this.mesh = new THREE.Mesh(geometry, material)
    this.mesh.position.set(
      this.initialPosition.x,
      this.initialPosition.y,
      this.initialPosition.z
    )
    this.mesh.castShadow = true
    this.mesh.receiveShadow = true
    
    // 添加到场景
    this.sceneManager.addObject(this.physicsId, this.mesh)
  }
  
  /**
   * 创建彩球材质（带有数字标记）
   */
  createColoredBallMaterial() {
    // 创建Canvas来绘制数字
    const canvas = document.createElement('canvas')
    const size = 256
    canvas.width = size
    canvas.height = size
    
    const context = canvas.getContext('2d')
    
    // 绘制背景
    context.fillStyle = '#' + this.color.toString(16).padStart(6, '0')
    context.fillRect(0, 0, size, size)
    
    // 绘制数字（白色）
    context.fillStyle = '#ffffff'
    context.font = 'bold 140px Arial'
    context.textAlign = 'center'
    context.textBaseline = 'middle'
    context.fillText(this.score.toString(), size / 2, size / 2)
    
    // 创建纹理
    const texture = new THREE.CanvasTexture(canvas)
    texture.wrapS = THREE.RepeatWrapping
    texture.wrapT = THREE.RepeatWrapping
    
    // 创建材质
    return new THREE.MeshPhysicalMaterial({
      map: texture,
      roughness: 0.15,
      metalness: 0.0,
      clearcoat: 0.5,
      clearcoatRoughness: 0.1
    })
  }
  
  /**
   * 创建高亮效果
   */
  createHighlight() {
    const geometry = new THREE.SphereGeometry(this.radius * 1.1, 32, 32)
    const material = new THREE.MeshBasicMaterial({
      color: 0x00ff00,
      transparent: true,
      opacity: 0.3,
      side: THREE.BackSide
    })
    
    this.highlightMesh = new THREE.Mesh(geometry, material)
    this.highlightMesh.visible = false
    
    // 添加到场景
    this.sceneManager.addObject(`${this.physicsId}_highlight`, this.highlightMesh)
  }
  
  /**
   * 创建物理体
   */
  createPhysicsBody() {
    const physicsBody = this.physicsEngine.createBallBody(
      this.radius,
      this.initialPosition,
      this.mass
    )
    
    // 添加到物理引擎
    this.physicsEngine.addBody(this.physicsId, physicsBody, this.mesh)
  }
  
  /**
   * 施加冲量（击球）
   * @param {Object} impulse - 冲量向量 {x, y, z}（世界坐标系）
   * @param {Object} relativePoint - 相对于质心的作用点（世界坐标系）{x, y, z}
   */
  applyImpulse(impulse, relativePoint = null) {
    if (relativePoint) {
      // 获取球的当前位置（质心位置）
      const position = this.getPosition()
      // 计算世界坐标系中的绝对位置
      const worldPoint = {
        x: position.x + relativePoint.x,
        y: position.y + relativePoint.y,
        z: position.z + relativePoint.z
      }
      // 使用世界坐标系施加冲量（不依赖于球的局部旋转）
      this.physicsEngine.applyImpulse(this.physicsId, impulse, worldPoint)
    } else {
      this.physicsEngine.applyImpulse(this.physicsId, impulse)
    }
  }
  
  /**
   * 重置球到初始位置
   */
  reset(position = null) {
    const pos = position || this.initialPosition
    this.physicsEngine.resetBody(this.physicsId, pos)
    
    // 同步视觉位置
    if (this.mesh) {
      this.mesh.position.set(pos.x, pos.y, pos.z)
      this.mesh.quaternion.identity()
    }
    
    this.isPocketed = false
    this.isActive = true
    this.setVisible(true)
  }
  
  /**
   * 设置可见性
   */
  setVisible(visible) {
    if (this.mesh) {
      this.mesh.visible = visible
    }
    if (this.highlightMesh) {
      this.highlightMesh.visible = visible && this.highlightMesh.visible
    }
    
    // 物理体处理
    const body = this.physicsEngine.bodies.get(this.physicsId)
    if (body) {
      if (visible) {
        // 显示时：动态物体，可以参与碰撞
        body.type = 1
        body.collisionFilterGroup = 1
        body.collisionFilterMask = -1
        // 确保物理体被唤醒，以便参与碰撞
        body.wakeUp()
      } else {
        // 隐藏时：禁用碰撞
        body.type = 2
        body.collisionFilterGroup = 0
        body.collisionFilterMask = 0
        // 重置速度并让物理体睡眠
        body.velocity.set(0, 0, 0)
        body.angularVelocity.set(0, 0, 0)
        body.sleep()
      }
    }
  }
  
  /**
   * 设置高亮显示
   */
  setHighlighted(highlighted) {
    if (this.highlightMesh) {
      this.highlightMesh.visible = highlighted
      
      if (highlighted) {
        // 同步高亮位置
        this.updateHighlightPosition()
      }
    }
  }
  
  /**
   * 更新高亮位置
   */
  updateHighlightPosition() {
    if (this.highlightMesh && this.mesh) {
      this.highlightMesh.position.copy(this.mesh.position)
    }
  }
  
  /**
   * 获取当前位置
   */
  getPosition() {
    const state = this.physicsEngine.getBodyState(this.physicsId)
    if (state) {
      return state.position
    }
    return this.initialPosition
  }
  
  /**
   * 获取当前速度
   */
  getVelocity() {
    const state = this.physicsEngine.getBodyState(this.physicsId)
    if (state) {
      return state.velocity
    }
    return { x: 0, y: 0, z: 0 }
  }
  
  /**
   * 检查球是否在移动
   */
  isMoving() {
    return this.physicsEngine.isBodyMoving(this.physicsId)
  }
  
  /**
   * 获取物理状态（用于回放）
   */
  getState() {
    return {
      type: this.type,
      position: this.getPosition(),
      velocity: this.getVelocity(),
      physicsState: this.physicsEngine.getBodyState(this.physicsId),
      isPocketed: this.isPocketed,
      isActive: this.isActive
    }
  }
  
  /**
   * 设置物理状态（用于回放）
   */
  setState(state) {
    if (state.physicsState) {
      this.physicsEngine.setBodyState(this.physicsId, state.physicsState)
    }
    if (state.isPocketed !== undefined) {
      this.isPocketed = state.isPocketed
    }
    if (state.isActive !== undefined) {
      this.isActive = state.isActive
    }
    if (state.position && this.mesh) {
      this.mesh.position.set(state.position.x, state.position.y, state.position.z)
    }
  }
  
  /**
   * 标记为入袋
   */
  pocket() {
    this.isPocketed = true
    this.isActive = false
    this.setVisible(false)
  }
  
  /**
   * 清理资源
   */
  dispose() {
    // 从场景移除
    this.sceneManager.removeObject(this.physicsId)
    this.sceneManager.removeObject(`${this.physicsId}_highlight`)
    
    // 从物理引擎移除
    this.physicsEngine.removeBody(this.physicsId)
  }
}
