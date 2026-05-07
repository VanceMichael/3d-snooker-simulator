import * as THREE from 'three'
import { SceneManager } from './SceneManager'
import { PhysicsEngine } from './PhysicsEngine'
import { SnookerTable, SNOOKER_CONSTANTS, BALL_POSITIONS } from './SnookerTable'
import { Ball } from './Ball'
import { PoolCue } from './PoolCue'
import { AimLine } from './AimLine'
import { ScoreSystem } from './ScoreSystem'
import { ReplaySystem } from './ReplaySystem'

// 事件发射器（简单实现）
class EventEmitter {
  constructor() {
    this.events = {}
  }
  
  on(event, callback) {
    if (!this.events[event]) {
      this.events[event] = []
    }
    this.events[event].push(callback)
  }
  
  emit(event, data) {
    if (this.events[event]) {
      this.events[event].forEach(callback => callback(data))
    }
  }
  
  off(event, callback) {
    if (this.events[event]) {
      this.events[event] = this.events[event].filter(cb => cb !== callback)
    }
  }
}

export class GameEngine extends EventEmitter {
  constructor(container) {
    super()
    
    this.container = container
    
    // 核心组件
    this.sceneManager = null
    this.physicsEngine = null
    this.table = null
    this.cue = null
    this.aimLine = null
    this.scoreSystem = null
    this.replaySystem = null
    
    // 游戏对象
    this.balls = new Map()  // key: ballId, value: Ball instance
    this.cueBall = null
    
    // 事件绑定标志（防止重复绑定）
    this.isEventsBound = false
    
    // 游戏状态
    this.gameState = {
      isPlaying: false,
      isReplaying: false,
      isAiming: true,
      currentShotPower: 50,
      currentSpinType: 'none',
      hasValidShot: false,
      isFoul: false
    }
    
    // 鼠标状态
    this.mouseState = {
      isDown: false,
      startX: 0,
      startY: 0,
      currentX: 0,
      currentY: 0,
      deltaX: 0,
      deltaY: 0,
      moveDistanceSinceDown: 0
    }
    
    // 瞄准相关状态
    this.aimingState = {
      hoveredTargetBall: null,
      lastValidDirection: { x: 1, y: 0, z: 0 },
      isDraggingCamera: false,
      isLocked: false,          // 瞄准锁定状态
      lockedDirection: { x: 1, y: 0, z: 0 }  // 锁定的方向
    }
    
    // 杆法相关状态
    this.spinState = {
      type: 'none',
      effectPreview: null
    }
    
    // 时间管理
    this.lastTime = performance.now()
    this.fixedTimeStep = 1 / 60
    
    // 事件队列
    this.eventQueue = []
    
    // 初始化
    this.init()
  }
  
  /**
   * 初始化游戏引擎
   */
  init() {
    // 1. 创建场景管理器
    this.sceneManager = new SceneManager(this.container)
    
    // 2. 创建物理引擎
    this.physicsEngine = new PhysicsEngine()
    
    // 3. 创建球台
    this.table = new SnookerTable(this.sceneManager, this.physicsEngine)
    
    // 4. 创建计分系统
    this.scoreSystem = new ScoreSystem()
    
    // 5. 创建回放系统
    this.replaySystem = new ReplaySystem()
    
    // 6. 创建球
    this.createBalls()
    
    // 7. 创建球杆（默认隐藏，不显示球杆）
    this.cue = new PoolCue(this.sceneManager)
    this.cue.setTargetBall(this.cueBall)
    this.cue.setVisible(false)
    
    // 8. 创建瞄准线
    this.aimLine = new AimLine(this.sceneManager)
    
    // 9. 绑定事件
    this.bindEvents()
    
    // 10. 开始录制初始状态
    this.startRecording()
  }
  
  /**
   * 创建所有球
   */
  createBalls() {
    // 创建母球
    this.cueBall = new Ball('cue', this.sceneManager, this.physicsEngine)
    this.balls.set('cue', this.cueBall)
    
    // 创建红球（15个）
    const redPositions = BALL_POSITIONS.reds
    for (let i = 0; i < redPositions.length; i++) {
      const pos = {
        x: redPositions[i].x,
        y: SNOOKER_CONSTANTS.BALL_RADIUS,
        z: redPositions[i].z
      }
      const ball = new Ball('red', this.sceneManager, this.physicsEngine, pos)
      this.balls.set(`red_${i}`, ball)
    }
    
    // 创建彩球
    const colorTypes = ['yellow', 'green', 'brown', 'blue', 'pink', 'black']
    for (const type of colorTypes) {
      const ball = new Ball(type, this.sceneManager, this.physicsEngine)
      this.balls.set(type, ball)
    }
  }
  
  /**
   * 绑定事件
   */
  bindEvents() {
    // 防止重复绑定
    if (this.isEventsBound) return
    this.isEventsBound = true
    
    const canvas = this.container.querySelector('canvas')
    if (!canvas) return
    
    // 鼠标按下
    canvas.addEventListener('mousedown', (e) => {
      if (this.gameState.isPlaying || this.gameState.isReplaying) return
      
      this.mouseState.isDown = true
      this.mouseState.startX = e.clientX
      this.mouseState.startY = e.clientY
      this.mouseState.currentX = e.clientX
      this.mouseState.currentY = e.clientY
      this.mouseState.moveDistanceSinceDown = 0
      
      // 标记可能开始拖拽相机
      this.aimingState.isDraggingCamera = false
    })
    
    // 鼠标移动
    canvas.addEventListener('mousemove', (e) => {
      if (this.gameState.isPlaying || this.gameState.isReplaying) return
      
      // 检查鼠标是否在 UI 元素上（如果是，不更新瞄准）
      const targetElement = document.elementFromPoint(e.clientX, e.clientY)
      if (targetElement && targetElement !== canvas && 
          targetElement.closest('.ui-container')) {
        // 鼠标在 UI 元素上，不更新瞄准
        return
      }
      
      const deltaX = e.clientX - this.mouseState.currentX
      const deltaY = e.clientY - this.mouseState.currentY
      
      // 记录鼠标移动（用于相机拖拽）
      this.mouseState.deltaX = deltaX
      this.mouseState.deltaY = deltaY
      this.mouseState.currentX = e.clientX
      this.mouseState.currentY = e.clientY
      
      // 计算按下后的移动距离（用于判断是点击还是拖拽）
      if (this.mouseState.isDown) {
        this.mouseState.moveDistanceSinceDown += Math.sqrt(deltaX * deltaX + deltaY * deltaY)
        
        // 如果移动距离超过阈值，标记为相机拖拽
        if (this.mouseState.moveDistanceSinceDown > 5) {
          this.aimingState.isDraggingCamera = true
        }
      }
      
      // 如果没有按下鼠标或没有拖拽相机，且瞄准未锁定，更新瞄准
      if ((!this.mouseState.isDown || !this.aimingState.isDraggingCamera) && !this.aimingState.isLocked) {
        // 先尝试检测鼠标悬停的目标球
        this.updateHoveredBall(e.clientX, e.clientY)
        
        // 如果没有悬停的目标球，使用自由瞄准
        if (!this.aimingState.hoveredTargetBall) {
          this.updateFreeAiming(e.clientX, e.clientY)
        }
      }
    })
    
    // 鼠标释放
    canvas.addEventListener('mouseup', (e) => {
      if (this.gameState.isPlaying || this.gameState.isReplaying) return
      
      // 判断是点击还是拖拽（移动距离小于5像素视为点击）
      const isClick = this.mouseState.moveDistanceSinceDown < 5
      
      if (isClick && this.aimingState.hoveredTargetBall) {
        // 点击了目标球：保持瞄准该球（已经在悬停时瞄准了）
        // 这里可以添加额外的视觉反馈
      }
      
      this.mouseState.isDown = false
      this.aimingState.isDraggingCamera = false
    })
    
    // 鼠标离开
    canvas.addEventListener('mouseleave', () => {
      this.mouseState.isDown = false
      this.aimingState.isDraggingCamera = false
    })
    
    // 键盘事件（用于锁定瞄准和快捷击球）
    window.addEventListener('keydown', (e) => {
      if (this.gameState.isPlaying || this.gameState.isReplaying) return
      
      // 空格键：切换瞄准锁定
      if (e.code === 'Space' || e.key === ' ') {
        e.preventDefault()  // 防止页面滚动
        this.toggleAimLock()
      }
      
      // 回车键：快捷击球（无论是否锁定都可以击球）
      if (e.code === 'Enter') {
        e.preventDefault()  // 防止触发按钮默认行为
        this.emit('quickShot')
      }
    })
  }
  
  /**
   * 切换瞄准锁定状态
   */
  toggleAimLock() {
    this.aimingState.isLocked = !this.aimingState.isLocked
    
    if (this.aimingState.isLocked) {
      // 锁定当前方向
      this.aimingState.lockedDirection = this.cue.getAimDirection()
      this.emit('aimLocked', { 
        direction: this.aimingState.lockedDirection,
        message: '瞄准已锁定（按空格键解锁，按回车键快捷击球）'
      })
    } else {
      // 解除锁定
      this.emit('aimUnlocked', {
        message: '瞄准已解锁'
      })
    }
  }
  
  /**
   * 获取瞄准锁定状态
   */
  isAimLocked() {
    return this.aimingState.isLocked
  }
  
  /**
   * 击球
   */
  shoot(power, spinType) {
    if (this.gameState.isPlaying || this.gameState.isReplaying) return
    
    // 设置力度和杆法
    this.gameState.currentShotPower = power
    this.gameState.currentSpinType = spinType
    this.cue.setPower(power)
    this.cue.setSpinType(spinType)
    
    // 执行击球
    const shotParams = this.cue.shoot()
    if (!shotParams) return
    
    // 对母球施加冲量
    this.cueBall.applyImpulse(shotParams.impulse, shotParams.localPoint)
    
    // 更新游戏状态
    this.gameState.isPlaying = true
    this.gameState.hasValidShot = false
    this.gameState.isFoul = false
    
    // 击球后自动解锁瞄准
    this.aimingState.isLocked = false
    
    // 隐藏球杆和瞄准线
    this.cue.setVisible(false)
    this.aimLine.setVisible(false)
    
    // 发射事件
    this.emit('shotStart', {
      power,
      spinType,
      direction: shotParams.direction
    })
    
    // 添加事件到队列
    this.eventQueue.push({
      type: 'shot_start',
      power,
      spinType,
      timestamp: performance.now()
    })
  }
  
  /**
   * 更新游戏状态（每帧调用）
   */
  update() {
    const currentTime = performance.now()
    const deltaTime = (currentTime - this.lastTime) / 1000
    this.lastTime = currentTime
    
    // 限制最大时间步长
    const clampedDeltaTime = Math.min(deltaTime, 0.05)
    
    if (this.gameState.isReplaying) {
      this.updatePlayback(clampedDeltaTime)
    } else {
      this.updateGame(clampedDeltaTime)
    }
    
    // 渲染场景
    this.sceneManager.render()
  }
  
  /**
   * 更新游戏逻辑
   */
  updateGame(deltaTime) {
    // 1. 更新物理引擎
    this.physicsEngine.update(this.fixedTimeStep)
    
    // 2. 更新瞄准（如果在瞄准阶段）
    if (!this.gameState.isPlaying) {
      this.updateAiming(deltaTime)
    }
    
    // 3. 检测球是否静止
    if (this.gameState.isPlaying) {
      this.checkShotEnd()
    }
    
    // 4. 检测入袋
    this.checkPockets()
    
    // 5. 检测出界（新增：防止球飞出桌台后的处理）
    this.checkOutOfBounds()
    
    // 6. 录制帧（如果在录制）
    if (this.replaySystem.isRecordingActive()) {
      this.recordCurrentFrame(deltaTime)
    }
    
    // 7. 更新高亮显示
    this.updateHighlights()
  }
  
  /**
   * 更新瞄准
   */
  updateAiming(deltaTime) {
    // 如果瞄准已锁定，使用锁定的方向
    if (this.aimingState.isLocked) {
      this.cue.setAimDirection(this.aimingState.lockedDirection)
    } else {
      // 如果有悬停的目标球，瞄准该球
      if (this.aimingState.hoveredTargetBall) {
        const cueBallPos = this.cueBall.getPosition()
        const targetPos = this.aimingState.hoveredTargetBall.getPosition()
        
        // 计算方向向量：从母球指向目标球
        const direction = {
          x: targetPos.x - cueBallPos.x,
          y: 0,
          z: targetPos.z - cueBallPos.z
        }
        
        // 归一化方向向量
        const length = Math.sqrt(direction.x * direction.x + direction.z * direction.z)
        if (length > 0.001) {
          direction.x /= length
          direction.z /= length
          
          this.aimingState.lastValidDirection = { ...direction }
          this.cue.setAimDirection(direction)
        }
      }
    }
    
    // 更新球杆
    this.cue.update()
    
    // 更新瞄准线（传入杆法类型）
    const cueBallPos = this.cueBall.getPosition()
    const aimDirection = this.cue.getAimDirection()
    const spinType = this.gameState.currentSpinType
    
    // 获取活动的球（用于碰撞预测）
    const activeBalls = Array.from(this.balls.values()).filter(
      ball => ball !== this.cueBall && ball.isActive && !ball.isPocketed
    )
    
    this.aimLine.setAim(cueBallPos, aimDirection, activeBalls, spinType)
    this.aimLine.update()
  }
  
  /**
   * 更新鼠标悬停的目标球（使用射线检测）
   */
  updateHoveredBall(clientX, clientY) {
    if (!this.sceneManager || !this.balls) return
    
    // 获取 canvas 元素
    const canvas = this.container.querySelector('canvas')
    if (!canvas) return
    
    // 计算相对于 canvas 的坐标
    const rect = canvas.getBoundingClientRect()
    const x = clientX - rect.left
    const y = clientY - rect.top
    
    // 收集所有目标球的 mesh（排除母球）
    const targetMeshes = []
    const meshToBallMap = new Map()
    
    for (const [ballId, ball] of this.balls) {
      if (ball.type === 'cue') continue  // 排除母球
      if (!ball.isActive || ball.isPocketed) continue  // 排除入袋或非活动的球
      
      if (ball.mesh) {
        targetMeshes.push(ball.mesh)
        meshToBallMap.set(ball.mesh, ball)
      }
    }
    
    // 射线检测
    const intersects = this.sceneManager.raycast(x, y, targetMeshes)
    
    if (intersects.length > 0) {
      // 有命中的球
      const hitMesh = intersects[0].object
      const hitBall = meshToBallMap.get(hitMesh)
      
      if (hitBall) {
        this.aimingState.hoveredTargetBall = hitBall
        // 鼠标样式显示为可点击
        canvas.style.cursor = 'pointer'
        return
      }
    }
    
    // 没有命中任何目标球
    this.aimingState.hoveredTargetBall = null
    canvas.style.cursor = 'default'
  }
  
  /**
   * 自由瞄准：根据鼠标在球台上的位置计算瞄准方向
   * 当鼠标没有悬停在目标球上时使用
   */
  updateFreeAiming(clientX, clientY) {
    if (!this.sceneManager || !this.cueBall) return
    
    const canvas = this.container.querySelector('canvas')
    if (!canvas) return
    
    // 获取母球位置
    const cueBallPos = this.cueBall.getPosition()
    
    // 将鼠标屏幕坐标转换为 3D 球台平面上的点
    // 使用射线检测找到鼠标在球台平面（y=0）上的交点
    
    // 计算相对于 canvas 的坐标
    const rect = canvas.getBoundingClientRect()
    const x = clientX - rect.left
    const y = clientY - rect.top
    
    // 使用 Three.js 射线检测
    const raycaster = new THREE.Raycaster()
    const mouse = new THREE.Vector2()
    
    mouse.x = (x / canvas.clientWidth) * 2 - 1
    mouse.y = -(y / canvas.clientHeight) * 2 + 1
    
    raycaster.setFromCamera(mouse, this.sceneManager.camera)
    
    // 创建球台平面（y=0 水平平面）
    const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0)
    const intersectPoint = new THREE.Vector3()
    
    raycaster.ray.intersectPlane(plane, intersectPoint)
    
    if (intersectPoint) {
      // 计算从母球指向交点的方向
      const direction = {
        x: intersectPoint.x - cueBallPos.x,
        y: 0,
        z: intersectPoint.z - cueBallPos.z
      }
      
      // 归一化方向向量
      const length = Math.sqrt(direction.x * direction.x + direction.z * direction.z)
      if (length > 0.001) {
        direction.x /= length
        direction.z /= length
        
        this.aimingState.lastValidDirection = { ...direction }
        this.cue.setAimDirection(direction)
      }
    }
  }
  
  /**
   * 检测击球是否结束
   */
  checkShotEnd() {
    // 检查所有球是否静止
    const allBalls = Array.from(this.balls.values())
    const allAtRest = this.physicsEngine.areAllBallsAtRest(
      allBalls.map(ball => ball.physicsId)
    )
    
    if (allAtRest) {
      // 所有球静止，击球结束
      this.gameState.isPlaying = false
      
      // 处理计分系统
      const result = this.scoreSystem.onShotEnd(
        this.gameState.isFoul,
        this.gameState.hasValidShot
      )
      
      // 重置彩球
      if (result.resetColors && result.colorsToReset) {
        this.resetColorBalls(result.colorsToReset)
      }
      
      // 显示瞄准线（球杆保持隐藏）
      this.aimLine.setVisible(true)
      
      // 发射事件
      this.emit('shotEnd', {
        hasValidShot: this.gameState.hasValidShot,
        isFoul: this.gameState.isFoul
      })
      
      // 添加事件到队列
      this.eventQueue.push({
        type: 'shot_end',
        hasValidShot: this.gameState.hasValidShot,
        isFoul: this.gameState.isFoul,
        timestamp: performance.now()
      })
      
      // 发射分数更新事件
      this.emit('scoreUpdate', this.scoreSystem.getScores())
      this.emit('breakScoreUpdate', this.scoreSystem.getBreakScore())
      this.emit('currentBallUpdate', this.getCurrentBallName())
      this.emit('remainingRedsUpdate', this.scoreSystem.getRemainingRedBalls())
    }
  }
  
  /**
   * 检测入袋
   */
  checkPockets() {
    const pockets = this.table.getPockets()
    
    for (const [ballId, ball] of this.balls) {
      if (ball.isPocketed || !ball.isActive) continue
      
      const position = ball.getPosition()
      
      // 检查是否入袋
      for (const pocket of pockets) {
        const dx = position.x - pocket.position.x
        const dz = position.z - pocket.position.z
        const distance = Math.sqrt(dx * dx + dz * dz)
        
        if (distance < pocket.radius) {
          // 球入袋
          this.onBallPocketed(ball, ballId)
          break
        }
      }
    }
  }
  
  /**
   * 检测球是否出界
   * 当球飞出桌台边界时，检测并处理
   */
  checkOutOfBounds() {
    // 球台边界（稍微放宽一点，考虑到袋口）
    const { TABLE_INNER_WIDTH, TABLE_INNER_HEIGHT } = SNOOKER_CONSTANTS
    const margin = 0.1  // 边界余量，超过这个距离视为出界
    
    for (const [ballId, ball] of this.balls) {
      if (ball.isPocketed || !ball.isActive) continue
      
      const position = ball.getPosition()
      
      // 检查是否出界（位置超出球台边界太多，或者y坐标过低表示球已经掉下去了）
      const isOutOfBounds = 
        position.x > TABLE_INNER_WIDTH / 2 + margin ||
        position.x < -TABLE_INNER_WIDTH / 2 - margin ||
        position.z > TABLE_INNER_HEIGHT / 2 + margin ||
        position.z < -TABLE_INNER_HEIGHT / 2 - margin ||
        position.y < -0.5  // y坐标过低，球已经掉出桌台
      
      if (isOutOfBounds) {
        this.onBallOutOfBounds(ball, ballId)
      }
    }
  }
  
  /**
   * 处理球出界
   */
  onBallOutOfBounds(ball, ballId) {
    // 如果是母球出界，需要特殊处理（犯规，重置到D区）
    if (ball.type === 'cue') {
      // 标记为犯规
      this.gameState.isFoul = true
      
      // 重置母球到D区（开球线后）
      this.resetCueBallToDZone()
      
      // 添加事件到队列
      this.eventQueue.push({
        type: 'cue_ball_out_of_bounds',
        ballId: ballId,
        timestamp: performance.now()
      })
      
      // 发射事件
      this.emit('cueBallOutOfBounds', {
        message: '白球出界！对手获得球权'
      })
    } else {
      // 其他球出界（这在实际斯诺克中很少见，但作为安全机制）
      // 对于红球，如果出界，视为入袋处理
      // 对于彩球，如果出界，需要重置到初始位置并判犯规
      
      if (ball.type === 'red') {
        // 红球出界视为入袋
        this.onBallPocketed(ball, ballId)
      } else {
        // 彩球出界，判犯规并重置彩球
        this.gameState.isFoul = true
        ball.reset()  // 重置到初始位置
        
        this.eventQueue.push({
          type: 'color_ball_out_of_bounds',
          ballType: ball.type,
          ballId: ballId,
          timestamp: performance.now()
        })
        
        this.emit('colorBallOutOfBounds', {
          ballType: ball.type,
          message: '彩球出界！犯规'
        })
      }
    }
  }
  
  /**
   * 重置母球到D区
   * 根据斯诺克规则，白球出界后，对手可以在D区任意放置白球
   * 这里简化处理：重置到开球线后的默认位置
   */
  resetCueBallToDZone() {
    if (!this.cueBall) return
    
    // D区的默认位置（开球线后，球台左侧）
    // 使用初始位置的z值，避免与褐色球（z=0）在视觉上重叠
    const dZonePosition = {
      x: BALL_POSITIONS.cue.x,  // 开球线位置 x=-1.2
      y: SNOOKER_CONSTANTS.BALL_RADIUS,
      z: BALL_POSITIONS.cue.z   // 使用初始z值 0.15，避免与褐色球重叠
    }
    
    // 重置母球物理状态和位置
    this.cueBall.reset(dZonePosition)
    
    // 确保母球可见且激活
    this.cueBall.isPocketed = false
    this.cueBall.isActive = true
    this.cueBall.setVisible(true)
    
    // 重置瞄准状态
    this.aimingState.isLocked = false
    this.aimingState.hoveredTargetBall = null
    
    // 重新设置球杆的目标球
    if (this.cue) {
      this.cue.setTargetBall(this.cueBall)
    }
    
    // 确保瞄准线可见
    this.aimLine.setVisible(true)
    
    // 更新瞄准状态，确保瞄准线基于新的母球位置
    // 这会在下一帧的 updateAiming 中自动处理
  }
  
  /**
   * 处理球入袋
   */
  onBallPocketed(ball, ballId) {
    const isCueBall = ball.type === 'cue'
    
    // 处理计分
    const result = this.scoreSystem.onBallPocketed(ball.type, isCueBall)
    
    if (isCueBall) {
      // 白球入袋：犯规，需要重置到D区，而不是标记为入袋
      this.gameState.isFoul = true
      // 立即重置白球到D区
      this.resetCueBallToDZone()
    } else {
      // 其他球入袋：正常标记为入袋
      ball.pocket()
      
      if (result.valid) {
        this.gameState.hasValidShot = true
      }
      
      if (result.foul) {
        this.gameState.isFoul = true
      }
    }
    
    // 添加事件到队列
    this.eventQueue.push({
      type: 'pocket',
      ballType: ball.type,
      ballId: ballId,
      position: ball.getPosition(),
      score: result.scoreAdded,
      isFoul: result.foul,
      timestamp: performance.now()
    })
    
    // 发射事件
    this.emit('ballPocketed', {
      ballType: ball.type,
      ballId,
      position: ball.getPosition(),
      result
    })
  }
  
  /**
   * 重置彩球
   */
  resetColorBalls(colorsToReset) {
    for (const color of colorsToReset) {
      const ball = this.balls.get(color)
      if (ball) {
        ball.reset()
      }
    }
  }
  
  /**
   * 更新高亮显示
   */
  updateHighlights() {
    const currentBallType = this.scoreSystem.getCurrentBallType()
    
    for (const [ballId, ball] of this.balls) {
      if (ball.type === 'cue') continue
      
      let shouldHighlight = false
      
      if (currentBallType === 'red' && ball.type === 'red') {
        shouldHighlight = true
      } else if (currentBallType === 'color' && ball.type !== 'red') {
        shouldHighlight = true
      } else if (this.scoreSystem.isColorClearancePhase()) {
        // 清彩阶段，高亮当前应该击打的彩球
        const colorOrder = ['yellow', 'green', 'brown', 'blue', 'pink', 'black']
        const pocketedColors = new Set()
        for (const [id, b] of this.balls) {
          if (b.isPocketed && b.type !== 'red' && b.type !== 'cue') {
            pocketedColors.add(b.type)
          }
        }
        
        const nextColorIndex = colorOrder.findIndex(c => !pocketedColors.has(c))
        if (nextColorIndex !== -1 && ball.type === colorOrder[nextColorIndex]) {
          shouldHighlight = true
        }
      }
      
      ball.setHighlighted(shouldHighlight && ball.isActive && !ball.isPocketed)
    }
  }
  
  /**
   * 开始录制
   */
  startRecording() {
    const id = this.replaySystem.startRecording()
    
    // 记录初始状态
    const initialState = {
      balls: {},
      score: this.scoreSystem.getScores()
    }
    
    for (const [ballId, ball] of this.balls) {
      initialState.balls[ballId] = ball.getState()
    }
    
    this.replaySystem.recordInitialState(initialState)
    
    return id
  }
  
  /**
   * 录制当前帧
   */
  recordCurrentFrame(deltaTime) {
    const gameState = {
      balls: {},
      cue: null,
      events: [...this.eventQueue]
    }
    
    // 记录球的状态
    for (const [ballId, ball] of this.balls) {
      const state = this.physicsEngine.getBodyState(ball.physicsId)
      if (state) {
        gameState.balls[ballId] = {
          ...state,
          isPocketed: ball.isPocketed,
          isVisible: ball.mesh ? ball.mesh.visible : true
        }
      }
    }
    
    // 记录球杆状态
    if (this.cue && this.cue.cueGroup) {
      gameState.cue = {
        position: {
          x: this.cue.cueGroup.position.x,
          y: this.cue.cueGroup.position.y,
          z: this.cue.cueGroup.position.z
        },
        rotation: {
          x: this.cue.cueGroup.rotation.x,
          y: this.cue.cueGroup.rotation.y,
          z: this.cue.cueGroup.rotation.z
        },
        aimDirection: this.cue.getAimDirection(),
        power: this.cue.power,
        spinType: this.cue.spinType
      }
    }
    
    this.replaySystem.recordFrame(gameState, deltaTime)
    
    // 清空事件队列
    this.eventQueue.length = 0
  }
  
  /**
   * 保存回放
   */
  saveReplay() {
    const score = this.scoreSystem.getBreakScore()
    const result = this.replaySystem.stopRecording(score, '精彩击球')
    
    // 开始新的录制
    this.startRecording()
    
    return result ? result.replay : null
  }
  
  /**
   * 播放回放
   */
  playReplay(replayData, onComplete) {
    if (!replayData) return
    
    this.gameState.isReplaying = true
    this.onReplayComplete = onComplete
    
    // 暂停录制
    this.replaySystem.stopRecording()
    
    // 隐藏球杆和瞄准线
    this.cue.setVisible(false)
    this.aimLine.setVisible(false)
    
    // 重置所有球的 mesh 状态（为回放做准备）
    // 注意：不调用 ball.reset()，因为它会修改物理体状态
    // 回放期间物理引擎不运行，我们直接操作 mesh
    for (const [ballId, ball] of this.balls) {
      if (ball.mesh) {
        // 重置 mesh 位置到初始位置（回放会覆盖）
        ball.mesh.position.set(
          ball.initialPosition.x,
          ball.initialPosition.y,
          ball.initialPosition.z
        )
        ball.mesh.quaternion.identity()
        // 确保可见
        ball.mesh.visible = true
      }
      if (ball.highlightMesh) {
        ball.highlightMesh.visible = false
      }
      ball.isPocketed = false
    }
    
    // 开始播放
    this.replaySystem.startPlayback(replayData)
    
    this.emit('replayStart')
  }
  
  /**
   * 停止回放
   */
  stopReplay() {
    this.gameState.isReplaying = false
    this.replaySystem.stopPlayback()
    
    // 显示球杆和瞄准线
    this.cue.setVisible(true)
    this.aimLine.setVisible(true)
    
    // 恢复游戏状态
    this.resetTable()
    
    // 重新开始录制
    this.startRecording()
    
    if (this.onReplayComplete) {
      this.onReplayComplete()
      this.onReplayComplete = null
    }
    
    this.emit('replayEnd')
  }
  
  /**
   * 更新回放
   */
  updatePlayback(deltaTime) {
    const result = this.replaySystem.updatePlayback(deltaTime)
    
    if (!result) return
    
    if (result.ended) {
      // 播放结束
      this.stopReplay()
      return
    }
    
    // 应用回放状态到球
    for (const [ballId, ballState] of Object.entries(result.balls)) {
      const ball = this.balls.get(ballId)
      if (ball) {
        // 更新位置和旋转（直接设置 mesh，不影响物理体）
        if (ball.mesh) {
          ball.mesh.position.set(
            ballState.position.x,
            ballState.position.y,
            ballState.position.z
          )
          if (ballState.rotation) {
            ball.mesh.quaternion.set(
              ballState.rotation.x,
              ballState.rotation.y,
              ballState.rotation.z,
              ballState.rotation.w
            )
          }
          // 直接设置 mesh 可见性（不调用 setVisible，因为它会修改物理体）
          ball.mesh.visible = ballState.isVisible !== false
        }
        
        // 更新高亮效果的可见性
        if (ball.highlightMesh) {
          ball.highlightMesh.visible = false
        }
        
        ball.isPocketed = ballState.isPocketed
      }
    }
    
    // 处理事件
    if (result.events && result.events.length > 0) {
      for (const event of result.events) {
        if (event.type === 'pocket') {
          this.emit('ballPocketed', event)
        }
      }
    }
  }
  
  /**
   * 重置球台
   */
  resetTable() {
    // 重置所有球
    for (const [ballId, ball] of this.balls) {
      ball.reset()
    }
    
    // 重置计分系统
    this.scoreSystem.reset()
    
    // 重置游戏状态
    this.gameState.isPlaying = false
    this.gameState.isReplaying = false
    this.gameState.hasValidShot = false
    this.gameState.isFoul = false
    
    // 重置瞄准状态
    this.aimingState.isLocked = false
    this.aimingState.hoveredTargetBall = null
    
    // 显示瞄准线（球杆保持隐藏）
    this.aimLine.setVisible(true)
    
    // 发射事件
    this.emit('scoreUpdate', this.scoreSystem.getScores())
    this.emit('breakScoreUpdate', 0)
    this.emit('currentBallUpdate', '红球')
    this.emit('remainingRedsUpdate', 15)
  }
  
  /**
   * 切换相机视角
   */
  toggleCamera() {
    if (this.sceneManager) {
      this.sceneManager.toggleCamera()
    }
  }
  
  /**
   * 设置球杆显示模式
   * @param {string} mode - 'full' (完整球杆) 或 'tipOnly' (仅杆头)
   */
  setCueDisplayMode(mode) {
    if (this.cue) {
      this.cue.setDisplayMode(mode)
      this.emit('cueDisplayModeChanged', { mode })
    }
  }
  
  /**
   * 获取球杆显示模式
   */
  getCueDisplayMode() {
    if (this.cue) {
      return this.cue.getDisplayMode()
    }
    return 'full'
  }
  
  /**
   * 切换球杆显示模式
   */
  toggleCueDisplayMode() {
    const currentMode = this.getCueDisplayMode()
    const newMode = currentMode === 'full' ? 'tipOnly' : 'full'
    this.setCueDisplayMode(newMode)
    return newMode
  }
  
  /**
   * 获取当前应该击打的球名称
   */
  getCurrentBallName() {
    const type = this.scoreSystem.getCurrentBallType()
    const names = {
      red: '红球',
      color: '彩球',
      free: '彩球'
    }
    return names[type] || type
  }
  
  /**
   * 清理资源
   */
  dispose() {
    // 清理球
    for (const [ballId, ball] of this.balls) {
      ball.dispose()
    }
    
    // 清理其他组件
    if (this.cue) this.cue.dispose()
    if (this.aimLine) this.aimLine.dispose()
    if (this.physicsEngine) this.physicsEngine.dispose()
    if (this.sceneManager) this.sceneManager.dispose()
  }
}

/**
 * 游戏引擎架构说明：
 * 
 * 1. 核心组件：
 *    - SceneManager: 管理 Three.js 场景、相机、渲染器
 *    - PhysicsEngine: 封装 Cannon.js 物理引擎
 *    - SnookerTable: 球台模型和物理边界
 *    - Ball: 单个球的视觉和物理表示
 *    - PoolCue: 球杆模型和击球控制
 *    - AimLine: 瞄准辅助线和碰撞预测
 *    - ScoreSystem: 斯诺克计分规则实现
 *    - ReplaySystem: 回放录制和播放
 * 
 * 2. 物理引擎集成：
 *    - 初始化阶段：创建物理世界，定义材料和接触特性
 *    - 游戏循环：每帧调用 world.step() 更新物理
 *    - 交互阶段：使用 applyImpulse 施加力，实现击球和杆法
 *    - 同步阶段：将物理体状态同步到 Three.js 网格
 * 
 * 3. 关键物理参数：
 *    - 摩擦系数 (friction): 控制滑动阻力
 *    - 弹性系数 (restitution): 控制碰撞反弹
 *    - 线性阻尼 (linearDamping): 模拟空气阻力
 *    - 角阻尼 (angularDamping): 模拟旋转减速
 * 
 * 4. 杆法实现：
 *    - 通过在不同的局部点施加冲量实现
 *    - 高杆：球上方施加力 → 向前旋转
 *    - 低杆：球下方施加力 → 向后旋转
 *    - 左/右塞：球左侧/右侧施加力 → 侧旋转
 */
