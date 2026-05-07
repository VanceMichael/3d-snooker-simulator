import * as THREE from 'three'
import { SNOOKER_CONSTANTS } from './SnookerTable'

export class AimLine {
  constructor(sceneManager) {
    this.sceneManager = sceneManager
    
    // 配置参数
    this.maxLength = 5.0        // 瞄准线最大长度
    this.segmentCount = 100     // 碰撞检测分段数
    this.ballRadius = SNOOKER_CONSTANTS.BALL_RADIUS  // 从常量获取球半径
    
    // 球台尺寸（从常量获取）
    this.tableHalfWidth = SNOOKER_CONSTANTS.TABLE_INNER_WIDTH / 2
    this.tableHalfHeight = SNOOKER_CONSTANTS.TABLE_INNER_HEIGHT / 2
    this.cushionWidth = SNOOKER_CONSTANTS.CUSHION_WIDTH
    this.pocketRadius = SNOOKER_CONSTANTS.POCKET_RADIUS
    
    // 状态
    this.isVisible = true
    this.aimDirection = { x: 1, y: 0, z: 0 }
    this.startPosition = { x: 0, y: 0, z: 0 }
    this.spinType = 'none'      // 杆法类型
    
    // Three.js 对象
    this.lineGroup = null
    this.mainLine = null
    this.ghostBall = null
    this.predictedLines = []
    this.spinIndicator = null   // 杆法指示器
    
    // 目标球列表（用于碰撞预测）
    this.targetBalls = []
    
    // 杆法颜色配置
    this.spinColors = {
      none: 0x00ff00,       // 绿色 - 中杆
      top: 0x00ffff,        // 青色 - 高杆
      bottom: 0xff00ff,     // 洋红色 - 低杆
      left: 0xffff00,       // 黄色 - 左塞
      right: 0xff8800       // 橙色 - 右塞
    }
    
    // 杆法显示名称
    this.spinLabels = {
      none: '中杆',
      top: '高杆',
      bottom: '低杆',
      left: '左塞',
      right: '右塞'
    }
    
    // 创建瞄准线
    this.create()
  }
  
  /**
   * 创建瞄准线视觉元素
   */
  create() {
    this.lineGroup = new THREE.Group()
    
    // 1. 主瞄准线（虚线）
    this.mainLineMaterial = new THREE.LineDashedMaterial({
      color: this.spinColors.none,
      linewidth: 2,
      scale: 1,
      dashSize: 0.1,
      gapSize: 0.05,
      transparent: true,
      opacity: 0.8
    })
    
    const lineGeometry = new THREE.BufferGeometry()
    this.mainLine = new THREE.Line(lineGeometry, this.mainLineMaterial)
    this.lineGroup.add(this.mainLine)
    
    // 2. 预测轨迹线（碰撞后的路径）
    this.createPredictedLines()
    
    // 2.5 目标球碰撞后的轨迹线（新增：显示目标球被撞击后的运动路径）
    this.createTargetBallLines()
    
    // 3. 幽灵球（显示目标球的预期位置）
    this.ghostMaterial = new THREE.MeshBasicMaterial({
      color: this.spinColors.none,
      transparent: true,
      opacity: 0.3,
      wireframe: true
    })
    const ghostGeometry = new THREE.SphereGeometry(this.ballRadius, 32, 32)
    this.ghostBall = new THREE.Mesh(ghostGeometry, this.ghostMaterial)
    this.ghostBall.visible = false
    this.lineGroup.add(this.ghostBall)
    
    // 4. 杆法效果指示器（用于显示高杆/低杆/左塞/右塞的效果）
    this.createSpinIndicator()
    
    // 添加到场景
    this.sceneManager.addObject('aimLine', this.lineGroup)
  }
  
  /**
   * 创建杆法效果指示器
   */
  createSpinIndicator() {
    this.spinIndicator = new THREE.Group()
    
    // 箭头指示器（用于高杆/低杆）
    const arrowGeometry = new THREE.ConeGeometry(0.02, 0.08, 8)
    const arrowMaterial = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.8
    })
    
    // 前进箭头（高杆）
    this.topArrow = new THREE.Mesh(arrowGeometry, arrowMaterial)
    this.topArrow.rotation.z = Math.PI / 2
    this.topArrow.visible = false
    this.spinIndicator.add(this.topArrow)
    
    // 后退箭头（低杆）
    this.bottomArrow = new THREE.Mesh(arrowGeometry, arrowMaterial.clone())
    this.bottomArrow.rotation.z = -Math.PI / 2
    this.bottomArrow.visible = false
    this.spinIndicator.add(this.bottomArrow)
    
    // 旋转指示器（用于左塞/右塞）- 使用圆环
    const ringGeometry = new THREE.RingGeometry(0.02, 0.04, 16)
    const ringMaterial = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.8,
      side: THREE.DoubleSide
    })
    
    // 左塞旋转指示
    this.leftSpinRing = new THREE.Mesh(ringGeometry, ringMaterial)
    this.leftSpinRing.visible = false
    this.spinIndicator.add(this.leftSpinRing)
    
    // 右塞旋转指示
    this.rightSpinRing = new THREE.Mesh(ringGeometry, ringMaterial.clone())
    this.rightSpinRing.visible = false
    this.spinIndicator.add(this.rightSpinRing)
    
    this.lineGroup.add(this.spinIndicator)
  }
  
  /**
   * 创建预测轨迹线
   */
  createPredictedLines() {
    const maxPredictions = 3  // 最多预测3次碰撞
    
    for (let i = 0; i < maxPredictions; i++) {
      const material = new THREE.LineDashedMaterial({
        color: i === 0 ? 0xffff00 : 0xff8800,  // 第一次黄色，之后橙色
        linewidth: 1,
        scale: 1,
        dashSize: 0.08,
        gapSize: 0.04,
        transparent: true,
        opacity: 0.5 - i * 0.1
      })
      
      const geometry = new THREE.BufferGeometry()
      const line = new THREE.Line(geometry, material)
      
      this.predictedLines.push(line)
      this.lineGroup.add(line)
    }
  }
  
  /**
   * 创建目标球碰撞后的轨迹线
   * 显示目标球被母球撞击后的运动路径
   */
  createTargetBallLines() {
    this.targetBallLines = []  // 存储所有目标球轨迹线
    
    // 最多支持显示 5 个目标球的轨迹
    const maxTargetBalls = 5
    
    for (let i = 0; i < maxTargetBalls; i++) {
      // 每个目标球可以有多段轨迹（碰撞库边后）
      const targetLineGroup = new THREE.Group()
      
      // 主轨迹线（目标球被撞击后的第一段轨迹）
      const mainMaterial = new THREE.LineDashedMaterial({
        color: 0x00ffff,  // 青色 - 目标球轨迹
        linewidth: 2,
        scale: 1,
        dashSize: 0.06,
        gapSize: 0.03,
        transparent: true,
        opacity: 0.9
      })
      
      const mainGeometry = new THREE.BufferGeometry()
      const mainLine = new THREE.Line(mainGeometry, mainMaterial)
      targetLineGroup.add(mainLine)
      
      // 预测轨迹线（碰撞后的路径）
      const predictedMaterials = []
      for (let j = 0; j < 2; j++) {  // 每球最多预测2次库边碰撞
        const material = new THREE.LineDashedMaterial({
          color: 0x00cccc,  // 深青色
          linewidth: 1,
          scale: 1,
          dashSize: 0.05,
          gapSize: 0.025,
          transparent: true,
          opacity: 0.6 - j * 0.2
        })
        predictedMaterials.push(material)
        
        const geometry = new THREE.BufferGeometry()
        const line = new THREE.Line(geometry, material)
        targetLineGroup.add(line)
      }
      
      this.targetBallLines.push({
        group: targetLineGroup,
        mainLine: mainLine,
        predictedLines: targetLineGroup.children.slice(1),  // 除了第一个主线条
        visible: false
      })
      
      this.lineGroup.add(targetLineGroup)
    }
  }
  
  /**
   * 设置瞄准参数
   */
  setAim(startPosition, aimDirection, targetBalls = [], spinType = 'none') {
    this.startPosition = { ...startPosition }
    this.aimDirection = { ...aimDirection }
    this.targetBalls = targetBalls
    this.spinType = spinType
    
    // 更新颜色
    if (this.mainLineMaterial) {
      this.mainLineMaterial.color.setHex(this.spinColors[spinType] || this.spinColors.none)
    }
    if (this.ghostMaterial) {
      this.ghostMaterial.color.setHex(this.spinColors[spinType] || this.spinColors.none)
    }
  }
  
  /**
   * 更新瞄准线
   */
  update() {
    if (!this.isVisible) {
      this.lineGroup.visible = false
      return
    }
    
    this.lineGroup.visible = true
    
    // 计算瞄准路径
    const path = this.calculatePath()
    
    // 更新主瞄准线
    this.updateMainLine(path)
    
    // 更新预测线
    this.updatePredictedLines(path)
    
    // 更新幽灵球
    this.updateGhostBall(path)
    
    // 更新目标球碰撞后的轨迹（新增）
    this.updateTargetBallLines(path)
    
    // 更新杆法指示器
    this.updateSpinIndicator()
  }
  
  /**
   * 更新目标球碰撞后的轨迹线
   * 显示目标球被撞击后的运动路径
   */
  updateTargetBallLines(path) {
    // 先隐藏所有目标球轨迹线
    if (this.targetBallLines) {
      this.targetBallLines.forEach(tl => {
        tl.group.visible = false
        tl.visible = false
      })
    }
    
    // 计算目标球轨迹
    const targetBallPaths = this.calculateTargetBallPaths(path)
    
    if (targetBallPaths.length === 0 || !this.targetBallLines) return
    
    // 更新每个目标球的轨迹
    targetBallPaths.forEach((targetPath, index) => {
      if (index >= this.targetBallLines.length) return
      
      const tl = this.targetBallLines[index]
      tl.group.visible = true
      tl.visible = true
      
      // 更新主轨迹线
      const pathPoints = targetPath.path
      
      if (pathPoints.length >= 2) {
        // 更新主线条（第一段轨迹）
        const mainPoints = [
          pathPoints[0].position.x, pathPoints[0].position.y, pathPoints[0].position.z,
          pathPoints[1].position.x, pathPoints[1].position.y, pathPoints[1].position.z
        ]
        
        tl.mainLine.geometry.setAttribute(
          'position',
          new THREE.Float32BufferAttribute(mainPoints, 3)
        )
        tl.mainLine.computeLineDistances()
        
        // 更新预测线（后续碰撞后的轨迹）
        tl.predictedLines.forEach((line, lineIndex) => {
          const pathIndex = lineIndex + 2  // 从第2段开始
          
          if (pathIndex < pathPoints.length) {
            const prevPoint = pathPoints[pathIndex - 1]
            const currPoint = pathPoints[pathIndex]
            
            const points = [
              prevPoint.position.x, prevPoint.position.y, prevPoint.position.z,
              currPoint.position.x, currPoint.position.y, currPoint.position.z
            ]
            
            line.geometry.setAttribute(
              'position',
              new THREE.Float32BufferAttribute(points, 3)
            )
            line.computeLineDistances()
            line.visible = true
          } else {
            line.visible = false
          }
        })
      }
    })
  }
  
  /**
   * 更新杆法指示器
   */
  updateSpinIndicator() {
    if (!this.spinIndicator) return
    
    // 先隐藏所有指示器
    this.topArrow.visible = false
    this.bottomArrow.visible = false
    this.leftSpinRing.visible = false
    this.rightSpinRing.visible = false
    
    // 获取母球位置（路径起点）
    const cueBallPos = this.startPosition
    
    // 根据杆法类型显示相应的指示器
    switch (this.spinType) {
      case 'top':
        // 高杆：在母球前方显示前进箭头
        this.topArrow.visible = true
        this.topArrow.position.set(
          cueBallPos.x + this.aimDirection.x * 0.15,
          cueBallPos.y + 0.05,
          cueBallPos.z + this.aimDirection.z * 0.15
        )
        // 旋转箭头使其指向瞄准方向
        this.topArrow.rotation.set(
          Math.PI / 2,
          Math.atan2(this.aimDirection.x, this.aimDirection.z),
          0
        )
        break
        
      case 'bottom':
        // 低杆：在母球后方显示后退箭头
        this.bottomArrow.visible = true
        this.bottomArrow.position.set(
          cueBallPos.x + this.aimDirection.x * 0.15,
          cueBallPos.y + 0.05,
          cueBallPos.z + this.aimDirection.z * 0.15
        )
        // 旋转箭头使其指向瞄准方向
        this.bottomArrow.rotation.set(
          Math.PI / 2,
          Math.atan2(this.aimDirection.x, this.aimDirection.z) + Math.PI,
          0
        )
        break
        
      case 'left':
        // 左塞：显示逆时针旋转圆环
        this.leftSpinRing.visible = true
        this.leftSpinRing.position.set(
          cueBallPos.x,
          cueBallPos.y + 0.05,
          cueBallPos.z
        )
        this.leftSpinRing.rotation.x = Math.PI / 2
        // 添加旋转动画
        this.leftSpinRing.rotation.z = (this.leftSpinRing.rotation.z || 0) + 0.05
        break
        
      case 'right':
        // 右塞：显示顺时针旋转圆环
        this.rightSpinRing.visible = true
        this.rightSpinRing.position.set(
          cueBallPos.x,
          cueBallPos.y + 0.05,
          cueBallPos.z
        )
        this.rightSpinRing.rotation.x = Math.PI / 2
        // 添加旋转动画
        this.rightSpinRing.rotation.z = (this.rightSpinRing.rotation.z || 0) - 0.05
        break
        
      default:
        // 中杆：不显示额外指示器
        break
    }
  }
  
  /**
   * 计算瞄准路径（包括碰撞预测）
   * 使用光线追踪算法预测球的运动轨迹
   * 改进：添加目标球碰撞后的运动轨迹预测
   */
  calculatePath() {
    const path = []
    
    // 初始位置和方向
    let currentPos = { ...this.startPosition }
    let currentDir = { ...this.aimDirection }
    
    // 添加起点
    path.push({
      position: { ...currentPos },
      type: 'start'
    })
    
    // 追踪最多5次碰撞
    const maxCollisions = 5
    
    for (let collision = 0; collision < maxCollisions; collision++) {
      // 检查与其他球的碰撞
      const ballHit = this.checkBallCollision(currentPos, currentDir)
      
      // 检查与库边的碰撞
      const cushionHit = this.checkCushionCollision(currentPos, currentDir)
      
      // 确定最近的碰撞
      let nearestHit = null
      let nearestDistance = Infinity
      
      if (ballHit && ballHit.distance < nearestDistance) {
        nearestHit = ballHit
        nearestDistance = ballHit.distance
      }
      
      if (cushionHit && cushionHit.distance < nearestDistance) {
        nearestHit = cushionHit
        nearestDistance = cushionHit.distance
      }
      
      if (nearestHit) {
        path.push({
          position: { ...nearestHit.position },
          type: nearestHit.type,
          normal: nearestHit.normal,
          targetBall: nearestHit.targetBall,
          // 添加目标球碰撞后的方向（用于目标球轨迹预测）
          targetBallDirection: nearestHit.type === 'ball' ? nearestHit.normal : null,
          // 母球碰撞后的方向
          cueBallDirection: nearestHit.type === 'ball' 
            ? this.calculateCueBallDirectionAfterCollision(currentDir, nearestHit.normal)
            : null
        })
        
        // 计算反射方向
        if (nearestHit.type === 'cushion') {
          currentDir = this.reflectVector(currentDir, nearestHit.normal)
        } else if (nearestHit.type === 'ball') {
          // 球与球碰撞后的母球方向：沿切线方向
          // 这简化了真实物理（真实物理还涉及旋转、摩擦等）
          currentDir = this.calculateCueBallDirectionAfterCollision(currentDir, nearestHit.normal)
        }
        
        currentPos = {
          x: nearestHit.position.x + currentDir.x * 0.001,
          y: nearestHit.position.y,
          z: nearestHit.position.z + currentDir.z * 0.001
        }
      } else {
        // 没有碰撞，延伸到最大长度
        const endPos = {
          x: currentPos.x + currentDir.x * this.maxLength,
          y: currentPos.y,
          z: currentPos.z + currentDir.z * this.maxLength
        }
        
        path.push({
          position: endPos,
          type: 'end'
        })
        break
      }
    }
    
    return path
  }
  
  /**
   * 计算母球与目标球碰撞后的运动方向
   * 基于真实台球物理：
   * - 目标球沿两球中心连线方向（法线方向）运动
   * - 母球沿切线方向运动（与法线垂直）
   * 
   * @param {Object} incidentDirection - 母球入射方向
   * @param {Object} normal - 两球中心连线方向（从母球指向目标球）
   * @returns {Object} 母球碰撞后的运动方向
   */
  calculateCueBallDirectionAfterCollision(incidentDirection, normal) {
    // 计算入射方向在法线方向上的投影
    const dot = incidentDirection.x * normal.x + incidentDirection.z * normal.z
    
    // 如果是正碰（dot ≈ 1），母球应该停下来
    // 但为了显示轨迹，我们返回一个微小的方向
    if (Math.abs(dot - 1) < 0.01) {
      // 正碰：母球几乎停止，目标球沿法线方向运动
      // 这里返回一个很小的方向，用于显示
      return { x: 0.001, y: 0, z: 0.001 }
    }
    
    // 计算切线方向（母球碰撞后的运动方向）
    // 母球方向 = 入射方向 - 法线方向 * 投影
    const tangent = {
      x: incidentDirection.x - normal.x * dot,
      y: 0,
      z: incidentDirection.z - normal.z * dot
    }
    
    // 归一化切线方向
    const tangentLength = Math.sqrt(tangent.x * tangent.x + tangent.z * tangent.z)
    if (tangentLength > 0.001) {
      tangent.x /= tangentLength
      tangent.z /= tangentLength
    }
    
    return tangent
  }
  
  /**
   * 计算目标球碰撞后的运动轨迹
   * 这是一个额外的辅助线，显示目标球被撞击后的运动路径
   * 
   * @param {Object} path - 母球的路径
   * @returns {Array} 目标球的轨迹数组
   */
  calculateTargetBallPaths(path) {
    const targetBallPaths = []
    
    // 找到所有球碰撞点
    const ballHits = path.filter(p => p.type === 'ball' && p.targetBall)
    
    for (const hit of ballHits) {
      if (!hit.targetBallDirection) continue
      
      const targetBallPos = hit.targetBall.getPosition()
      
      // 目标球沿法线方向运动
      const targetDir = hit.targetBallDirection
      
      // 计算目标球的路径
      const targetPath = this.calculateSingleBallPath(
        targetBallPos,
        targetDir,
        hit.targetBall  // 排除自身
      )
      
      targetBallPaths.push({
        startPosition: { ...targetBallPos },
        direction: { ...targetDir },
        path: targetPath,
        targetBall: hit.targetBall
      })
    }
    
    return targetBallPaths
  }
  
  /**
   * 计算单个球的运动路径（用于目标球碰撞后的轨迹预测）
   * 
   * @param {Object} startPos - 起始位置
   * @param {Object} direction - 运动方向
   * @param {Object} excludeBall - 排除的球（避免与自身碰撞）
   * @returns {Array} 路径点数组
   */
  calculateSingleBallPath(startPos, direction, excludeBall = null) {
    const path = []
    
    let currentPos = { ...startPos }
    let currentDir = { ...direction }
    
    // 添加起点
    path.push({
      position: { ...currentPos },
      type: 'start'
    })
    
    // 追踪最多3次碰撞
    const maxCollisions = 3
    
    for (let collision = 0; collision < maxCollisions; collision++) {
      // 检查与其他球的碰撞（排除目标球自身）
      const ballHit = this.checkBallCollisionExcluding(currentPos, currentDir, excludeBall)
      
      // 检查与库边的碰撞
      const cushionHit = this.checkCushionCollision(currentPos, currentDir)
      
      // 确定最近的碰撞
      let nearestHit = null
      let nearestDistance = Infinity
      
      if (ballHit && ballHit.distance > 0.01 && ballHit.distance < nearestDistance) {
        nearestHit = ballHit
        nearestDistance = ballHit.distance
      }
      
      if (cushionHit && cushionHit.distance < nearestDistance) {
        nearestHit = cushionHit
        nearestDistance = cushionHit.distance
      }
      
      if (nearestHit) {
        path.push({
          position: { ...nearestHit.position },
          type: nearestHit.type,
          normal: nearestHit.normal
        })
        
        // 计算反射方向
        if (nearestHit.type === 'cushion') {
          currentDir = this.reflectVector(currentDir, nearestHit.normal)
        } else if (nearestHit.type === 'ball') {
          // 目标球碰撞其他球后，沿法线方向
          currentDir = { ...nearestHit.normal }
        }
        
        currentPos = {
          x: nearestHit.position.x + currentDir.x * 0.001,
          y: nearestHit.position.y,
          z: nearestHit.position.z + currentDir.z * 0.001
        }
      } else {
        // 没有碰撞，延伸到最大长度
        const endPos = {
          x: currentPos.x + currentDir.x * this.maxLength * 0.5,  // 目标球轨迹短一些
          y: currentPos.y,
          z: currentPos.z + currentDir.z * this.maxLength * 0.5
        }
        
        path.push({
          position: endPos,
          type: 'end'
        })
        break
      }
    }
    
    return path
  }
  
  /**
   * 检查与其他球的碰撞（排除指定球）
   * 用于目标球碰撞后的轨迹计算
   */
  checkBallCollisionExcluding(startPos, direction, excludeBall) {
    let nearestHit = null
    let nearestDistance = Infinity
    
    for (const ball of this.targetBalls) {
      if (excludeBall && ball === excludeBall) continue
      
      const ballPos = ball.getPosition()
      
      // 计算到球心的向量
      const toBall = {
        x: ballPos.x - startPos.x,
        y: ballPos.y - startPos.y,
        z: ballPos.z - startPos.z
      }
      
      // 计算方向向量上的投影
      const t = toBall.x * direction.x + toBall.y * direction.y + toBall.z * direction.z
      
      if (t <= 0) continue  // 球在后方
      
      // 计算最近点
      const closestPoint = {
        x: startPos.x + direction.x * t,
        y: startPos.y + direction.y * t,
        z: startPos.z + direction.z * t
      }
      
      // 计算到球心的距离
      const dx = ballPos.x - closestPoint.x
      const dy = ballPos.y - closestPoint.y
      const dz = ballPos.z - closestPoint.z
      const distance = Math.sqrt(dx * dx + dy * dy + dz * dz)
      
      // 检查是否会碰撞
      if (distance < this.ballRadius * 2) {
        // 计算碰撞点
        const hitDistance = t - Math.sqrt((this.ballRadius * 2) ** 2 - distance ** 2)
        
        if (hitDistance > 0.01 && hitDistance < nearestDistance) {
          nearestDistance = hitDistance
          
          const hitPoint = {
            x: startPos.x + direction.x * hitDistance,
            y: startPos.y,
            z: startPos.z + direction.z * hitDistance
          }
          
          // 计算法线方向
          const normal = {
            x: ballPos.x - startPos.x,
            y: 0,
            z: ballPos.z - startPos.z
          }
          const len = Math.sqrt(normal.x ** 2 + normal.z ** 2)
          normal.x /= len
          normal.z /= len
          
          nearestHit = {
            position: hitPoint,
            distance: hitDistance,
            type: 'ball',
            normal: normal,
            targetBall: ball
          }
        }
      }
    }
    
    return nearestHit
  }
  
  /**
   * 检查与其他球的碰撞
   */
  checkBallCollision(startPos, direction) {
    let nearestHit = null
    let nearestDistance = Infinity
    
    for (const ball of this.targetBalls) {
      const ballPos = ball.getPosition()
      
      // 计算到球心的向量
      const toBall = {
        x: ballPos.x - startPos.x,
        y: ballPos.y - startPos.y,
        z: ballPos.z - startPos.z
      }
      
      // 计算方向向量上的投影
      const t = toBall.x * direction.x + toBall.y * direction.y + toBall.z * direction.z
      
      if (t <= 0) continue  // 球在后方
      
      // 计算最近点
      const closestPoint = {
        x: startPos.x + direction.x * t,
        y: startPos.y + direction.y * t,
        z: startPos.z + direction.z * t
      }
      
      // 计算到球心的距离
      const dx = ballPos.x - closestPoint.x
      const dy = ballPos.y - closestPoint.y
      const dz = ballPos.z - closestPoint.z
      const distance = Math.sqrt(dx * dx + dy * dy + dz * dz)
      
      // 检查是否会碰撞
      if (distance < this.ballRadius * 2) {
        // 计算碰撞点
        const hitDistance = t - Math.sqrt((this.ballRadius * 2) ** 2 - distance ** 2)
        
        if (hitDistance > 0 && hitDistance < nearestDistance) {
          nearestDistance = hitDistance
          
          const hitPoint = {
            x: startPos.x + direction.x * hitDistance,
            y: startPos.y,
            z: startPos.z + direction.z * hitDistance
          }
          
          // 计算法线方向（从母球指向目标球）
          const normal = {
            x: ballPos.x - startPos.x,
            y: 0,
            z: ballPos.z - startPos.z
          }
          const len = Math.sqrt(normal.x ** 2 + normal.z ** 2)
          normal.x /= len
          normal.z /= len
          
          nearestHit = {
            position: hitPoint,
            distance: hitDistance,
            type: 'ball',
            normal: normal,
            targetBall: ball
          }
        }
      }
    }
    
    return nearestHit
  }
  
  /**
   * 检查与库边的碰撞
   * 改进：使用真实的库边位置，并考虑袋口间隙
   */
  checkCushionCollision(startPos, direction) {
    // 使用真实的库边位置
    // 库边位置 = 内沿边界 - 库边宽度/2
    const cushionX = this.tableHalfWidth - this.cushionWidth / 2  // 短边库边的 x 位置
    const cushionZ = this.tableHalfHeight - this.cushionWidth / 2  // 长边库边的 z 位置
    
    // 袋口间隙大小
    const pocketGap = this.pocketRadius * 2.5
    
    let nearestHit = null
    let nearestDistance = Infinity
    
    // 检查四个边界
    // 注意：库边在袋口位置有间隙，球可以从间隙中通过（入袋）
    const edges = [
      // 右库（短边，x正方向）
      { 
        axis: 'x', 
        value: cushionX, 
        normal: { x: -1, y: 0, z: 0 },
        // 短边库边在 z 方向上是分段的，在 z=0（中袋位置）有间隙
        hasGap: true,
        gapCenter: 0,
        gapSize: pocketGap
      },
      // 左库（短边，x负方向）
      { 
        axis: 'x', 
        value: -cushionX, 
        normal: { x: 1, y: 0, z: 0 },
        hasGap: true,
        gapCenter: 0,
        gapSize: pocketGap
      },
      // 顶库（长边，z正方向）
      { 
        axis: 'z', 
        value: cushionZ, 
        normal: { x: 0, y: 0, z: -1 },
        // 长边库边在 x 方向上是分段的，但中袋不在长边
        // 角袋位置有间隙：x = ±tableHalfWidth
        hasGap: false  // 简化处理：不考虑角袋间隙，因为球入袋后会被游戏逻辑处理
      },
      // 底库（长边，z负方向）
      { 
        axis: 'z', 
        value: -cushionZ, 
        normal: { x: 0, y: 0, z: 1 },
        hasGap: false
      }
    ]
    
    for (const edge of edges) {
      const dirComponent = edge.axis === 'x' ? direction.x : direction.z
      
      if (Math.abs(dirComponent) < 0.0001) continue  // 平行于边界
      
      const posComponent = edge.axis === 'x' ? startPos.x : startPos.z
      const t = (edge.value - posComponent) / dirComponent
      
      if (t <= 0) continue  // 边界在后方
      
      // 计算碰撞点
      const hitPoint = {
        x: startPos.x + direction.x * t,
        y: startPos.y,
        z: startPos.z + direction.z * t
      }
      
      // 检查是否在库边范围内（考虑间隙）
      let inRange = true
      
      if (edge.hasGap) {
        // 检查碰撞点是否在间隙内
        if (edge.axis === 'x') {
          // 短边库边：检查 z 是否在间隙内
          const distanceFromGapCenter = Math.abs(hitPoint.z - edge.gapCenter)
          if (distanceFromGapCenter < edge.gapSize / 2) {
            // 碰撞点在中袋间隙内，球会入袋，不与库边碰撞
            inRange = false
          } else {
            // 检查是否在库边范围内
            inRange = hitPoint.z >= -this.tableHalfHeight && hitPoint.z <= this.tableHalfHeight
          }
        } else {
          // 长边库边：检查 x 是否在间隙内（角袋）
          const distanceFromGapCenter1 = Math.abs(hitPoint.x - this.tableHalfWidth)
          const distanceFromGapCenter2 = Math.abs(hitPoint.x + this.tableHalfWidth)
          if (distanceFromGapCenter1 < edge.gapSize / 2 || distanceFromGapCenter2 < edge.gapSize / 2) {
            // 碰撞点在角袋间隙内
            inRange = false
          } else {
            // 检查是否在库边范围内
            inRange = hitPoint.x >= -this.tableHalfWidth && hitPoint.x <= this.tableHalfWidth
          }
        }
      } else {
        // 没有间隙，简单检查是否在范围内
        if (edge.axis === 'x') {
          inRange = hitPoint.z >= -this.tableHalfHeight && hitPoint.z <= this.tableHalfHeight
        } else {
          inRange = hitPoint.x >= -this.tableHalfWidth && hitPoint.x <= this.tableHalfWidth
        }
      }
      
      if (inRange && t < nearestDistance) {
        nearestDistance = t
        nearestHit = {
          position: hitPoint,
          distance: t,
          type: 'cushion',
          normal: edge.normal
        }
      }
    }
    
    return nearestHit
  }
  
  /**
   * 向量反射
   */
  reflectVector(incident, normal) {
    const dot = incident.x * normal.x + incident.y * normal.y + incident.z * normal.z
    return {
      x: incident.x - 2 * dot * normal.x,
      y: incident.y - 2 * dot * normal.y,
      z: incident.z - 2 * dot * normal.z
    }
  }
  
  /**
   * 更新主瞄准线
   */
  updateMainLine(path) {
    if (path.length < 2) return
    
    const points = []
    for (let i = 0; i < path.length; i++) {
      points.push(
        path[i].position.x,
        path[i].position.y,
        path[i].position.z
      )
    }
    
    this.mainLine.geometry.setAttribute(
      'position',
      new THREE.Float32BufferAttribute(points, 3)
    )
    this.mainLine.computeLineDistances()
  }
  
  /**
   * 更新预测线
   */
  updatePredictedLines(path) {
    // 隐藏所有预测线
    this.predictedLines.forEach(line => {
      line.visible = false
    })
    
    // 从第一次碰撞后开始显示预测线
    for (let i = 1; i < path.length - 1 && i - 1 < this.predictedLines.length; i++) {
      const line = this.predictedLines[i - 1]
      const start = path[i].position
      const end = path[i + 1].position
      
      line.geometry.setAttribute(
        'position',
        new THREE.Float32BufferAttribute([
          start.x, start.y, start.z,
          end.x, end.y, end.z
        ], 3)
      )
      line.computeLineDistances()
      line.visible = true
    }
  }
  
  /**
   * 更新幽灵球
   */
  updateGhostBall(path) {
    // 找到第一个球碰撞点
    const ballHit = path.find(p => p.type === 'ball')
    
    if (ballHit && ballHit.targetBall) {
      const targetBallPos = ballHit.targetBall.getPosition()
      
      // 计算幽灵球位置（在目标球后方，与瞄准方向相反）
      const ghostOffset = this.ballRadius * 2.2  // 稍微留一点间隙
      
      this.ghostBall.position.set(
        targetBallPos.x - this.aimDirection.x * ghostOffset,
        targetBallPos.y,
        targetBallPos.z - this.aimDirection.z * ghostOffset
      )
      this.ghostBall.visible = true
    } else {
      this.ghostBall.visible = false
    }
  }
  
  /**
   * 设置可见性
   */
  setVisible(visible) {
    this.isVisible = visible
    if (this.lineGroup) {
      this.lineGroup.visible = visible
    }
  }
  
  /**
   * 清理资源
   */
  dispose() {
    this.sceneManager.removeObject('aimLine')
  }
}
