import * as CANNON from 'cannon-es'

export class PhysicsEngine {
  constructor() {
    // 初始化 Cannon.js 物理世界
    this.world = new CANNON.World()
    this.world.gravity.set(0, -9.82, 0) // 重力加速度
    
    // 设置碰撞检测算法 - 使用更精确的 broadphase
    this.world.broadphase = new CANNON.NaiveBroadphase()
    
    // 求解器配置 - 提高迭代次数和精度
    this.world.solver.iterations = 30
    this.world.solver.tolerance = 0.001
    
    // 启用连续碰撞检测(CCD)，防止快速移动物体穿透
    this.world.allowSleep = true
    
    // 物理材料定义
    this.materials = {
      // 球台布料材料
      clothMaterial: new CANNON.Material('cloth'),
      // 球的材料
      ballMaterial: new CANNON.Material('ball'),
      // 边界材料
      cushionMaterial: new CANNON.Material('cushion'),
      // 袋口材料
      pocketMaterial: new CANNON.Material('pocket')
    }
    
    // 定义材料之间的接触特性
    this.setupContactMaterials()
    
    // 物理对象映射
    this.bodies = new Map() // key: object id, value: CANNON.Body
    this.pairs = new Map() // 用于关联 Three.js 对象和物理体
  }
  
  /**
   * 设置材料之间的接触特性
   * 这是物理引擎集成的关键部分，定义了不同物体之间的碰撞行为
   */
  setupContactMaterials() {
    // 球与球台布料的接触
    // 摩擦系数: 0.2 - 中等摩擦，模拟球在台呢上的滚动
    //  restitution: 0.1 - 低弹性，球不会在垂直方向弹起
    const ballClothContactMaterial = new CANNON.ContactMaterial(
      this.materials.ballMaterial,
      this.materials.clothMaterial,
      {
        friction: 0.2,
        restitution: 0.1,
        contactEquationStiffness: 1e8,
        contactEquationRelaxation: 3
      }
    )
    this.world.addContactMaterial(ballClothContactMaterial)
    
    // 球与球的接触
    // 摩擦系数: 0.05 - 低摩擦，模拟光滑的球表面
    //  restitution: 0.95 - 高弹性，真实的台球碰撞弹性
    const ballBallContactMaterial = new CANNON.ContactMaterial(
      this.materials.ballMaterial,
      this.materials.ballMaterial,
      {
        friction: 0.05,
        restitution: 0.95,
        contactEquationStiffness: 1e8,
        contactEquationRelaxation: 3
      }
    )
    this.world.addContactMaterial(ballBallContactMaterial)
    
    // 球与边界的接触
    // 摩擦系数: 0.1 - 较低摩擦
    //  restitution: 0.7 - 中等弹性，模拟球撞库边的反弹
    const ballCushionContactMaterial = new CANNON.ContactMaterial(
      this.materials.ballMaterial,
      this.materials.cushionMaterial,
      {
        friction: 0.1,
        restitution: 0.7,
        contactEquationStiffness: 1e8,
        contactEquationRelaxation: 3
      }
    )
    this.world.addContactMaterial(ballCushionContactMaterial)
  }
  
  /**
   * 创建球体的物理体
   * 这是物理引擎集成的核心函数之一
   */
  createBallBody(radius, position, mass = 1) {
    // 创建球体形状
    const shape = new CANNON.Sphere(radius)
    
    // 创建物理体
    const body = new CANNON.Body({
      mass: mass,
      position: new CANNON.Vec3(position.x, position.y, position.z),
      material: this.materials.ballMaterial,
      linearDamping: 0.5, // 增加线性阻尼，模拟台呢摩擦
      angularDamping: 0.5, // 增加角阻尼，模拟旋转减速
      sleepSpeedLimit: 0.005, // 更严格的休眠速度阈值
      sleepTimeLimit: 0.2 // 休眠时间阈值
    })
    
    // 添加形状到物理体
    body.addShape(shape)
    
    // 允许休眠，提高性能
    body.allowSleep = true
    
    // 启用连续碰撞检测(CCD)，防止快速移动的球穿透
    // 更严格的 CCD 设置：移动超过半径的25%时启用CCD
    body.ccdMotionThreshold = radius * 0.25
    // 扫描球体半径设置为球半径的100%，确保完全覆盖
    body.ccdSweptSphereRadius = radius
    
    return body
  }
  
  /**
   * 创建球台平面的物理体
   */
  createTableBody() {
    // 创建平面形状（作为球台表面）
    const groundShape = new CANNON.Plane()
    
    const groundBody = new CANNON.Body({
      mass: 0, // 静态物体，质量为0
      material: this.materials.clothMaterial
    })
    
    groundBody.addShape(groundShape)
    
    // 旋转平面使其水平（绕x轴旋转-90度）
    groundBody.quaternion.setFromEuler(-Math.PI / 2, 0, 0)
    
    return groundBody
  }
  
  /**
   * 创建边界物理体（库边）
   */
  createCushionBody(position, size, rotation = { x: 0, y: 0, z: 0 }) {
    // 使用盒子形状模拟库边
    const shape = new CANNON.Box(new CANNON.Vec3(size.x / 2, size.y / 2, size.z / 2))
    
    const body = new CANNON.Body({
      mass: 0, // 静态物体
      position: new CANNON.Vec3(position.x, position.y, position.z),
      material: this.materials.cushionMaterial
    })
    
    body.addShape(shape)
    body.quaternion.setFromEuler(rotation.x, rotation.y, rotation.z)
    
    return body
  }
  
  /**
   * 添加物理体到物理世界
   */
  addBody(id, body, threeObject = null) {
    this.bodies.set(id, body)
    this.world.addBody(body)
    
    if (threeObject) {
      this.pairs.set(id, { body, threeObject })
    }
    
    return body
  }
  
  /**
   * 从物理世界移除物理体
   */
  removeBody(id) {
    const body = this.bodies.get(id)
    if (body) {
      this.world.removeBody(body)
      this.bodies.delete(id)
      this.pairs.delete(id)
    }
  }
  
  /**
   * 更新物理世界
   * 这是游戏循环中调用的关键函数
   */
  update(dt = 1/60) {
    // 固定时间步长更新物理世界
    this.world.step(dt)
    
    // 同步物理体位置到 Three.js 对象
    this.syncPhysicsToGraphics()
  }
  
  /**
   * 同步物理模拟结果到渲染层
   * 这是物理引擎与渲染引擎集成的关键步骤
   */
  syncPhysicsToGraphics() {
    this.pairs.forEach(({ body, threeObject }) => {
      if (threeObject && body) {
        // 同步位置 - 使用 set 方法而不是 copy，确保兼容性
        threeObject.position.set(body.position.x, body.position.y, body.position.z)
        
        // 同步旋转 - 使用 set 方法而不是 copy
        threeObject.quaternion.set(
          body.quaternion.x,
          body.quaternion.y,
          body.quaternion.z,
          body.quaternion.w
        )
      }
    })
  }
  
  /**
   * 对球施加力（击球）
   * 这是实现击球控制的核心物理函数
   */
  applyImpulse(bodyId, impulse, point = null) {
    const body = this.bodies.get(bodyId)
    if (body) {
      // 唤醒物体（如果处于休眠状态）
      body.wakeUp()
      
      // 转换冲量向量
      const cannonImpulse = new CANNON.Vec3(impulse.x, impulse.y, impulse.z)
      
      if (point) {
        // 在指定点施加冲量（用于实现旋转效果）
        const cannonPoint = new CANNON.Vec3(point.x, point.y, point.z)
        body.applyImpulse(cannonImpulse, cannonPoint)
      } else {
        // 在质心施加冲量
        body.applyImpulse(cannonImpulse)
      }
    }
  }
  
  /**
   * 对球施加局部冲量（相对于物体坐标系）
   * 用于实现更精确的杆法控制
   */
  applyLocalImpulse(bodyId, impulse, localPoint = { x: 0, y: 0, z: 0 }) {
    const body = this.bodies.get(bodyId)
    if (body) {
      body.wakeUp()
      
      const cannonImpulse = new CANNON.Vec3(impulse.x, impulse.y, impulse.z)
      const cannonPoint = new CANNON.Vec3(localPoint.x, localPoint.y, localPoint.z)
      
      body.applyLocalImpulse(cannonImpulse, cannonPoint)
    }
  }
  
  /**
   * 设置物体速度
   */
  setVelocity(bodyId, velocity) {
    const body = this.bodies.get(bodyId)
    if (body) {
      body.velocity.set(velocity.x, velocity.y, velocity.z)
    }
  }
  
  /**
   * 设置物体角速度
   */
  setAngularVelocity(bodyId, angularVelocity) {
    const body = this.bodies.get(bodyId)
    if (body) {
      body.angularVelocity.set(angularVelocity.x, angularVelocity.y, angularVelocity.z)
    }
  }
  
  /**
   * 重置物体位置和速度
   */
  resetBody(bodyId, position, velocity = { x: 0, y: 0, z: 0 }) {
    const body = this.bodies.get(bodyId)
    if (body) {
      body.position.set(position.x, position.y, position.z)
      body.velocity.set(velocity.x, velocity.y, velocity.z)
      body.angularVelocity.set(0, 0, 0)
      body.quaternion.set(0, 0, 0, 1)
      body.sleep()
    }
  }
  
  /**
   * 获取物体状态
   */
  getBodyState(bodyId) {
    const body = this.bodies.get(bodyId)
    if (body) {
      return {
        position: {
          x: body.position.x,
          y: body.position.y,
          z: body.position.z
        },
        velocity: {
          x: body.velocity.x,
          y: body.velocity.y,
          z: body.velocity.z
        },
        angularVelocity: {
          x: body.angularVelocity.x,
          y: body.angularVelocity.y,
          z: body.angularVelocity.z
        },
        quaternion: {
          x: body.quaternion.x,
          y: body.quaternion.y,
          z: body.quaternion.z,
          w: body.quaternion.w
        },
        isSleeping: body.sleepState === CANNON.Body.SLEEPING
      }
    }
    return null
  }
  
  /**
   * 设置物体状态（用于回放功能）
   */
  setBodyState(bodyId, state) {
    const body = this.bodies.get(bodyId)
    if (body && state) {
      body.position.set(state.position.x, state.position.y, state.position.z)
      body.velocity.set(state.velocity.x, state.velocity.y, state.velocity.z)
      body.angularVelocity.set(
        state.angularVelocity.x,
        state.angularVelocity.y,
        state.angularVelocity.z
      )
      body.quaternion.set(
        state.quaternion.x,
        state.quaternion.y,
        state.quaternion.z,
        state.quaternion.w
      )
    }
  }
  
  /**
   * 检查物体是否在移动
   */
  isBodyMoving(bodyId) {
    const body = this.bodies.get(bodyId)
    if (body) {
      const speed = body.velocity.length()
      const angularSpeed = body.angularVelocity.length()
      return speed > 0.01 || angularSpeed > 0.01
    }
    return false
  }
  
  /**
   * 检查所有球是否都静止
   */
  areAllBallsAtRest(ballIds) {
    for (const id of ballIds) {
      if (this.isBodyMoving(id)) {
        return false
      }
    }
    return true
  }
  
  /**
   * 添加碰撞事件监听器
   */
  addCollisionListener(bodyId, callback) {
    const body = this.bodies.get(bodyId)
    if (body) {
      body.addEventListener('collide', (event) => {
        callback({
          body: event.body,
          contact: event.contact,
          targetBody: event.targetBody
        })
      })
    }
  }
  
  /**
   * 清理资源
   */
  dispose() {
    // 移除所有物理体
    this.bodies.forEach((body) => {
      this.world.removeBody(body)
    })
    this.bodies.clear()
    this.pairs.clear()
  }
}

/**
 * 物理引擎集成方案说明：
 * 
 * 1. 核心组件：
 *    - CANNON.World: 物理世界，管理所有物理模拟
 *    - CANNON.Body: 物理体，包含位置、速度、质量等属性
 *    - CANNON.Shape: 碰撞形状，定义物体的几何形状
 *    - CANNON.Material: 物理材料，定义表面特性（摩擦、弹性等）
 *    - CANNON.ContactMaterial: 接触材料，定义两种材料接触时的行为
 * 
 * 2. 关键集成点：
 *    a) 初始化阶段：
 *       - 创建物理世界，配置重力和求解器
 *       - 定义材料和接触特性
 *       - 创建物理体并关联到 Three.js 对象
 * 
 *    b) 游戏循环：
 *       - 调用 world.step(dt) 更新物理世界
 *       - 同步物理体状态到渲染层（位置、旋转）
 * 
 *    c) 交互阶段：
 *       - 使用 applyImpulse/applyLocalImpulse 施加力
 *       - 使用点冲量实现旋转效果（杆法）
 * 
 * 3. 物理参数调整：
 *    - 线性阻尼 (linearDamping): 模拟空气阻力
 *    - 角阻尼 (angularDamping): 模拟旋转减速
 *    - 摩擦系数 (friction): 控制滑动阻力
 *    - 弹性系数 (restitution): 控制碰撞反弹
 * 
 * 4. 性能优化：
 *    - 允许物体休眠 (allowSleep)
 *    - 使用简单碰撞形状（球体、盒子）
 *    - 合理设置 solver.iterations
 */
