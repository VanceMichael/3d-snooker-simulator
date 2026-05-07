import * as THREE from 'three'

export class PoolCue {
  constructor(sceneManager) {
    this.sceneManager = sceneManager
    
    // 球杆参数
    this.length = 1.5        // 球杆长度
    this.tipRadius = 0.01    // 杆头半径
    this.buttRadius = 0.03   // 杆尾半径
    this.offsetDistance = 0.5 // 瞄准线偏移距离
    
    // 状态
    this.isVisible = true
    this.power = 50           // 击球力度 (0-100)
    this.aimDirection = { x: 1, y: 0, z: 0 } // 瞄准方向
    this.spinType = 'none'    // 杆法类型: 'none', 'top', 'bottom', 'left', 'right'
    
    // 显示模式: 'full' (完整球杆) 或 'tipOnly' (仅杆头)
    this.displayMode = 'full'
    
    // Three.js 对象
    this.mesh = null
    this.cueGroup = null
    this.cueShaftGroup = null  // 杆身部分（不含杆头）
    this.cueTipGroup = null    // 杆头部分
    
    // 目标母球
    this.targetBall = null
    
    // 创建球杆
    this.create()
  }
  
  /**
   * 创建球杆模型
   */
  create() {
    this.cueGroup = new THREE.Group()
    
    // 创建杆身组（不含杆头装饰）
    this.cueShaftGroup = new THREE.Group()
    
    // 创建杆头组
    this.cueTipGroup = new THREE.Group()
    
    // 球杆主体（锥形）
    // 使用多个圆柱体模拟锥形
    const segments = 10
    const tipRadius = this.tipRadius
    const buttRadius = this.buttRadius
    const segmentLength = this.length / segments
    
    for (let i = 0; i < segments; i++) {
      const t = i / segments
      const radius = tipRadius + (buttRadius - tipRadius) * t
      
      const geometry = new THREE.CylinderGeometry(
        radius,
        radius + (buttRadius - tipRadius) / segments,
        segmentLength,
        32
      )
      
      const material = new THREE.MeshStandardMaterial({
        color: 0x8B4513,  // 木质棕色
        roughness: 0.4,
        metalness: 0.1
      })
      
      const segment = new THREE.Mesh(geometry, material)
      segment.position.y = -this.length / 2 + segmentLength * (i + 0.5)
      segment.castShadow = true
      
      this.cueShaftGroup.add(segment)
    }
    
    // 杆头装饰
    const tipGeometry = new THREE.CylinderGeometry(
      this.tipRadius * 0.8,
      this.tipRadius,
      0.02,
      32
    )
    const tipMaterial = new THREE.MeshStandardMaterial({
      color: 0x111111,  // 黑色杆头
      roughness: 0.9
    })
    const tipMesh = new THREE.Mesh(tipGeometry, tipMaterial)
    tipMesh.position.y = -this.length / 2 - 0.01
    this.cueTipGroup.add(tipMesh)
    
    // 添加一个瞄准指示器（小圆环）
    const indicatorGeometry = new THREE.RingGeometry(
      this.tipRadius * 1.5,
      this.tipRadius * 2,
      32
    )
    const indicatorMaterial = new THREE.MeshBasicMaterial({
      color: 0x00ff00,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.8
    })
    const indicatorMesh = new THREE.Mesh(indicatorGeometry, indicatorMaterial)
    indicatorMesh.rotation.x = Math.PI / 2
    indicatorMesh.position.y = -this.length / 2 - 0.05
    this.cueTipGroup.add(indicatorMesh)
    
    // 杆尾装饰（添加到杆身组）
    const buttGeometry = new THREE.CylinderGeometry(
      this.buttRadius,
      this.buttRadius * 1.2,
      0.05,
      32
    )
    const buttMaterial = new THREE.MeshStandardMaterial({
      color: 0x2F4F4F,  // 深灰色
      roughness: 0.3,
      metalness: 0.5
    })
    const buttMesh = new THREE.Mesh(buttGeometry, buttMaterial)
    buttMesh.position.y = this.length / 2 + 0.025
    this.cueShaftGroup.add(buttMesh)
    
    // 将杆身和杆头添加到主组
    this.cueGroup.add(this.cueShaftGroup)
    this.cueGroup.add(this.cueTipGroup)
    
    // 初始旋转：球杆沿 Y 轴创建，杆头在 -Y 方向
    // 绕 X 轴转 -90 度，让球杆沿 -Z 方向（杆头朝前）
    this.cueGroup.rotation.x = -Math.PI / 2
    
    // 添加到场景
    this.sceneManager.addObject('cue', this.cueGroup)
  }
  
  /**
   * 设置目标母球
   */
  setTargetBall(ball) {
    this.targetBall = ball
  }
  
  /**
   * 更新球杆位置和方向
   */
  update(mouseDelta = null) {
    if (!this.targetBall || !this.isVisible) return
    
    // 获取母球位置
    const ballPosition = this.targetBall.getPosition()
    
    // 如果有鼠标移动，更新瞄准方向
    if (mouseDelta) {
      // 简单的旋转控制
      const sensitivity = 0.005
      
      // 计算当前方向向量
      const currentAngle = Math.atan2(this.aimDirection.z, this.aimDirection.x)
      const newAngle = currentAngle - mouseDelta.x * sensitivity
      
      this.aimDirection = {
        x: Math.cos(newAngle),
        y: 0,
        z: Math.sin(newAngle)
      }
    }
    
    // 计算球杆位置
    // 球杆应该在母球后方，与瞄准方向相反
    const offsetMultiplier = 0.3 + this.power * 0.004  // 力度越大，球杆越远
    
    const cuePosition = {
      x: ballPosition.x - this.aimDirection.x * offsetMultiplier,
      y: ballPosition.y + 0.02,  // 稍微高于球台
      z: ballPosition.z - this.aimDirection.z * offsetMultiplier
    }
    
    // 设置球杆位置
    this.cueGroup.position.set(cuePosition.x, cuePosition.y, cuePosition.z)
    
    // 计算球杆旋转：使用 Three.js 的四元数来正确指向目标
    // 球杆初始沿 Y 轴，杆头在 -Y 方向
    // 我们需要让 -Y 方向指向 aimDirection 方向（从母球指向目标）
    
    // 重置旋转
    this.cueGroup.rotation.set(0, 0, 0)
    
    // 球杆沿 Y 轴创建，杆头在 -Y 方向
    // 我们需要让杆头指向 aimDirection 方向（从母球指向目标）
    
    // 方法：
    // 1. 先绕 X 轴旋转 -90 度，让杆头（-Y）沿 -Z 方向
    // 2. 然后绕 Y 轴旋转，让 -Z 方向指向 aimDirection
    
    // aimDirection = (x, 0, z) 是从母球指向目标的方向
    // 我们想要 -Z 方向（杆头）指向 aimDirection
    
    // 计算角度：在 X-Z 平面上的旋转
    // -Z 方向需要旋转到 (x, 0, z)
    // 使用 atan2(x, -z) 来计算角度
    const angle = Math.atan2(this.aimDirection.x, -this.aimDirection.z)
    
    // 先绕 X 轴转 -90 度，让杆头（-Y）沿 -Z 方向
    // rotation.x = Math.PI / 2 会让 -Y 转到 +Z（杆尾方向）
    // rotation.x = -Math.PI / 2 会让 -Y 转到 -Z（杆头方向）
    this.cueGroup.rotation.x = -Math.PI / 2
    
    // 绕 Y 轴旋转，让 -Z 方向（杆头）指向 aimDirection
    this.cueGroup.rotation.y = angle
    
    // 应用杆法效果（轻微倾斜球杆）
    this.applySpinEffect()
  }
  
  /**
   * 应用杆法效果
   */
  applySpinEffect() {
    if (!this.cueGroup) return
    
    // 重置旋转
    const originalX = this.cueGroup.rotation.x
    const originalY = this.cueGroup.rotation.y
    const originalZ = this.cueGroup.rotation.z
    
    // 根据杆法类型调整
    const tiltAngle = 0.1  // 倾斜角度
    
    switch (this.spinType) {
      case 'top':
        // 高杆：球杆向下倾斜，击打母球上半部分
        this.cueGroup.rotation.x = originalX - tiltAngle
        break
      case 'bottom':
        // 低杆：球杆向上倾斜，击打母球下半部分
        this.cueGroup.rotation.x = originalX + tiltAngle
        break
      case 'left':
        // 左塞：击打母球左侧
        this.cueGroup.rotation.z = originalZ + tiltAngle
        break
      case 'right':
        // 右塞：击打母球右侧
        this.cueGroup.rotation.z = originalZ - tiltAngle
        break
      default:
        // 中杆：不倾斜
        break
    }
  }
  
  /**
   * 设置杆法
   */
  setSpinType(spinType) {
    this.spinType = spinType
  }
  
  /**
   * 设置力度
   */
  setPower(power) {
    this.power = Math.max(0, Math.min(100, power))
  }
  
  /**
   * 执行击球
   * 返回击球参数（用于物理引擎）
   */
  shoot() {
    if (!this.targetBall) return null
    
    // 计算击球力度
    const maxForce = 15  // 最大力度
    const force = (this.power / 100) * maxForce
    
    // 计算冲量向量
    const impulse = {
      x: this.aimDirection.x * force,
      y: 0,  // 水平击球，不施加垂直力
      z: this.aimDirection.z * force
    }
    
    // 计算局部作用点（用于实现杆法效果）
    const localPoint = this.getSpinImpulsePoint()
    
    return {
      impulse,
      localPoint,
      direction: { ...this.aimDirection },
      power: this.power
    }
  }
  
  /**
   * 根据杆法类型获取局部作用点
   * 这是实现不同杆法效果的关键
   * 坐标系说明：
   * - x 轴：沿球台长度方向，-x 是底库，+x 是顶库
   * - z 轴：沿球台宽度方向，-z 是右侧，+z 是左侧
   * - y 轴：垂直向上
   * - aimDirection = (dx, 0, dz) 是瞄准方向
   */
  getSpinImpulsePoint() {
    const radius = this.targetBall.radius
    const offset = radius * 0.5  // 偏移量
    
    // 获取瞄准方向
    const dx = this.aimDirection.x
    const dz = this.aimDirection.z
    
    switch (this.spinType) {
      case 'top':
        // 高杆：在瞄准方向的前方施加力（前进旋转）
        // 作用点 = 瞄准方向 * offset
        return { 
          x: dx * offset, 
          y: 0, 
          z: dz * offset 
        }
      case 'bottom':
        // 低杆：在瞄准方向的后方施加力（后退旋转）
        // 作用点 = -瞄准方向 * offset
        return { 
          x: -dx * offset, 
          y: 0, 
          z: -dz * offset 
        }
      case 'left':
        // 左塞：在瞄准方向的左侧施加力（左侧旋转）
        // 在 x-z 平面上，向左的垂直方向是 (-dz, 0, dx)
        // 验证：如果瞄准方向是 (1, 0, 0)，左侧应该是 (0, 0, 1) 方向
        // 代入 (-dz, 0, dx)：dz=0, dx=1，得到 (0, 0, 1) ✓
        return { 
          x: dz * offset, 
          y: 0, 
          z: -dx * offset 
        }
      case 'right':
        // 右塞：在瞄准方向的右侧施加力（右侧旋转）
        // 在 x-z 平面上，向右的垂直方向是 (dz, 0, -dx)
        // 验证：如果瞄准方向是 (1, 0, 0)，右侧应该是 (0, 0, -1) 方向
        // 代入 (dz, 0, -dx)：dz=0, dx=1，得到 (0, 0, -1) ✓
        return { 
          x: -dz * offset, 
          y: 0, 
          z: dx * offset 
        }
      default:
        // 中杆：在质心施加力
        return { x: 0, y: 0, z: 0 }
    }
  }
  
  /**
   * 设置可见性
   */
  setVisible(visible) {
    this.isVisible = visible
    if (this.cueGroup) {
      this.cueGroup.visible = visible
    }
    // 根据显示模式控制杆身和杆头的可见性
    this.updateDisplayVisibility()
  }
  
  /**
   * 设置显示模式
   * @param {string} mode - 'full' (完整球杆) 或 'tipOnly' (仅杆头)
   */
  setDisplayMode(mode) {
    if (mode !== 'full' && mode !== 'tipOnly') {
      console.warn('Invalid display mode:', mode)
      return
    }
    this.displayMode = mode
    this.updateDisplayVisibility()
  }
  
  /**
   * 获取当前显示模式
   */
  getDisplayMode() {
    return this.displayMode
  }
  
  /**
   * 更新显示可见性
   */
  updateDisplayVisibility() {
    if (!this.cueShaftGroup || !this.cueTipGroup) return
    
    if (this.displayMode === 'tipOnly') {
      // 仅显示杆头
      this.cueShaftGroup.visible = false
      this.cueTipGroup.visible = this.isVisible
    } else {
      // 显示完整球杆
      this.cueShaftGroup.visible = this.isVisible
      this.cueTipGroup.visible = this.isVisible
    }
  }
  
  /**
   * 获取瞄准方向
   */
  getAimDirection() {
    return { ...this.aimDirection }
  }
  
  /**
   * 设置瞄准方向
   */
  setAimDirection(direction) {
    this.aimDirection = {
      x: direction.x || 1,
      y: direction.y || 0,
      z: direction.z || 0
    }
    
    // 归一化
    const length = Math.sqrt(
      this.aimDirection.x * this.aimDirection.x +
      this.aimDirection.z * this.aimDirection.z
    )
    if (length > 0.001) {
      this.aimDirection.x /= length
      this.aimDirection.z /= length
    }
  }
  
  /**
   * 清理资源
   */
  dispose() {
    this.sceneManager.removeObject('cue')
  }
}

/**
 * 杆法实现原理说明：
 * 
 * 1. 高杆（Top Spin）：
 *    - 击打母球上半部分
 *    - 施加向前的旋转
 *    - 碰撞后母球继续前进
 *    - 实现：在球的局部坐标系中，在z轴负方向施加力（假设z轴指向运动方向）
 * 
 * 2. 低杆（Back Spin / Screw）：
 *    - 击打母球下半部分
 *    - 施加向后的旋转
 *    - 碰撞后母球向后退
 *    - 实现：在球的局部坐标系中，在z轴正方向施加力
 * 
 * 3. 左塞（Left Side Spin）：
 *    - 击打母球左侧
 *    - 施加左侧旋转
 *    - 碰撞库边时向左偏移
 *    - 实现：在球的局部坐标系中，在y轴负方向施加力
 * 
 * 4. 右塞（Right Side Spin）：
 *    - 击打母球右侧
 *    - 施加右侧旋转
 *    - 碰撞库边时向右偏移
 *    - 实现：在球的局部坐标系中，在y轴正方向施加力
 * 
 * 5. 中杆（Stun / Center Ball）：
 *    - 击打母球中心
 *    - 不施加额外旋转
 *    - 碰撞后母球停止（理想情况下）
 *    - 实现：在质心施加力
 * 
 * 注意：实际的物理效果还取决于：
 * - 摩擦系数
 * - 碰撞 restitution
 * - 球与台呢的滚动摩擦
 */
