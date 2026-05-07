import * as THREE from 'three'

/**
 * 斯诺克球台尺寸标准（单位：米，基于实际尺寸缩放）
 * 实际斯诺克球台尺寸：
 * - 内沿尺寸：3.569m × 1.778m
 * - 外沿尺寸：约 3.8m × 2.0m
 * - 球直径：52.5mm
 */
export const SNOOKER_CONSTANTS = {
  // 球台尺寸
  TABLE_INNER_WIDTH: 3.569,    // 内沿宽度（长度方向）
  TABLE_INNER_HEIGHT: 1.778,   // 内沿高度（宽度方向）
  TABLE_OUTER_WIDTH: 3.8,      // 外沿宽度
  TABLE_OUTER_HEIGHT: 2.0,     // 外沿高度
  TABLE_HEIGHT: 0.85,          // 球台高度
  CUSHION_WIDTH: 0.06,         // 库边宽度
  POCKET_RADIUS: 0.08,         // 袋口半径
  
  // 球的参数
  BALL_RADIUS: 0.02625,        // 球半径（52.5mm直径）
  BALL_MASS: 1,                 // 球质量
  
  // 颜色定义
  COLORS: {
    RED: 0xff0000,
    YELLOW: 0xffff00,
    GREEN: 0x00ff00,
    BROWN: 0x8B4513,
    BLUE: 0x0000ff,
    PINK: 0xff69b4,
    BLACK: 0x000000,
    WHITE: 0xffffff,
    CLOTH: 0x006400,           // 深绿色台呢
    WOOD: 0x8B4513,            // 木质边框
    CUSHION: 0x2F4F4F          // 库边颜色
  },
  
  // 球的分数
  BALL_SCORES: {
    red: 1,
    yellow: 2,
    green: 3,
    brown: 4,
    blue: 5,
    pink: 6,
    black: 7
  }
}

/**
 * 球的初始位置（相对于球台中心）
 * 坐标系说明：
 * - x轴：球台长度方向，-x是底库方向，+x是顶库方向
 * - z轴：球台宽度方向，-z是右侧，+z是左侧
 * - 开球线（baulk line）位于 x = -1.0（距离底库约292mm）
 * - D区是开球线后方的半圆区域，半径约292mm
 * 
 * 位置调整说明：
 * - 母球（白球）：初始在开球线中点（D区边界）
 * - 彩球位置：黄色球在右侧，绿色球在左侧，褐色球在D区半圆线中点
 */
export const BALL_POSITIONS = {
  // 母球：初始在 D 区半圆线弧顶位置
  // D区是开球线后方的半圆区域，弧顶在 x=-1.292, z=0
  cue: { x: -1.292, z: 0 },
  
  // 红球（三角形排列，右侧）
  reds: (() => {
    const positions = []
    const startX = 1.0  // 三角形顶点位置（靠近顶库）
    const spacing = SNOOKER_CONSTANTS.BALL_RADIUS * 2.2  // 球间距
    
    for (let row = 0; row < 5; row++) {
      const ballsInRow = row + 1
      const startZ = -row * spacing / 2
      
      for (let col = 0; col < ballsInRow; col++) {
        positions.push({
          x: startX + row * spacing,
          z: startZ + col * spacing
        })
      }
    }
    return positions
  })(),
  
  // 彩球位置（斯诺克标准位置）
  // 注意：根据实际视觉效果调整
  // 黄色球(2分)：开球线左侧（z正方向）
  yellow: { x: -1.0, z: 0.292 },
  // 绿色球(3分)：开球线右侧（z负方向）
  green: { x: -1.0, z: -0.292 },
  // 褐色球(4分)：开球线中点
  brown: { x: -1.0, z: 0 },
  // 蓝色球(5分)：球台中点
  blue: { x: 0, z: 0 },
  // 粉色球(6分)：蓝球和黑球之间
  pink: { x: 0.7, z: 0 },
  // 黑色球(7分)：顶库附近
  black: { x: 1.3, z: 0 }
}

export class SnookerTable {
  constructor(sceneManager, physicsEngine) {
    this.sceneManager = sceneManager
    this.physicsEngine = physicsEngine
    
    // 球台组件
    this.tableMesh = null
    this.cushions = []
    this.pockets = []
    
    // 创建球台
    this.create()
  }
  
  /**
   * 创建完整的球台
   */
  create() {
    // 创建球台主体
    this.createTableBody()
    
    // 创建台呢
    this.createCloth()
    
    // 创建库边
    this.createCushions()
    
    // 创建袋口
    this.createPockets()
    
    // 创建标记线
    this.createMarkings()
    
    // 创建物理边界
    this.createPhysicsBoundaries()
  }
  
  /**
   * 创建球台主体（木质结构）
   */
  createTableBody() {
    const { TABLE_OUTER_WIDTH, TABLE_OUTER_HEIGHT, TABLE_HEIGHT, COLORS } = SNOOKER_CONSTANTS
    
    // 球台主体（长方体）
    const bodyGeometry = new THREE.BoxGeometry(
      TABLE_OUTER_WIDTH,
      TABLE_HEIGHT * 0.3,
      TABLE_OUTER_HEIGHT
    )
    
    const bodyMaterial = new THREE.MeshStandardMaterial({
      color: COLORS.WOOD,
      roughness: 0.7,
      metalness: 0.1
    })
    
    const bodyMesh = new THREE.Mesh(bodyGeometry, bodyMaterial)
    bodyMesh.position.y = -TABLE_HEIGHT / 2 + TABLE_HEIGHT * 0.15
    bodyMesh.receiveShadow = true
    
    // 桌腿
    const legGeometry = new THREE.CylinderGeometry(0.08, 0.1, TABLE_HEIGHT * 0.7, 8)
    const legMaterial = new THREE.MeshStandardMaterial({
      color: COLORS.WOOD,
      roughness: 0.6,
      metalness: 0.1
    })
    
    const legPositions = [
      { x: TABLE_OUTER_WIDTH / 2 - 0.15, z: TABLE_OUTER_HEIGHT / 2 - 0.15 },
      { x: -TABLE_OUTER_WIDTH / 2 + 0.15, z: TABLE_OUTER_HEIGHT / 2 - 0.15 },
      { x: TABLE_OUTER_WIDTH / 2 - 0.15, z: -TABLE_OUTER_HEIGHT / 2 + 0.15 },
      { x: -TABLE_OUTER_WIDTH / 2 + 0.15, z: -TABLE_OUTER_HEIGHT / 2 + 0.15 }
    ]
    
    const tableGroup = new THREE.Group()
    tableGroup.add(bodyMesh)
    
    legPositions.forEach(pos => {
      const leg = new THREE.Mesh(legGeometry, legMaterial)
      leg.position.set(pos.x, -TABLE_HEIGHT / 2 + TABLE_HEIGHT * 0.35, pos.z)
      leg.castShadow = true
      leg.receiveShadow = true
      tableGroup.add(leg)
    })
    
    // 边框装饰
    const railWidth = 0.1
    const railHeight = 0.08
    const railGeometry = new THREE.BoxGeometry(
      TABLE_OUTER_WIDTH + railWidth * 2,
      railHeight,
      TABLE_OUTER_HEIGHT + railWidth * 2
    )
    
    const railMaterial = new THREE.MeshStandardMaterial({
      color: 0x5D3A1A,
      roughness: 0.5,
      metalness: 0.2
    })
    
    const railMesh = new THREE.Mesh(railGeometry, railMaterial)
    railMesh.position.y = -TABLE_HEIGHT * 0.1
    railMesh.castShadow = true
    tableGroup.add(railMesh)
    
    this.tableMesh = tableGroup
    this.sceneManager.addObject('table', tableGroup)
  }
  
  /**
   * 创建台呢
   */
  createCloth() {
    const { TABLE_INNER_WIDTH, TABLE_INNER_HEIGHT, COLORS } = SNOOKER_CONSTANTS
    
    const clothGeometry = new THREE.PlaneGeometry(
      TABLE_INNER_WIDTH,
      TABLE_INNER_HEIGHT
    )
    
    const clothMaterial = new THREE.MeshStandardMaterial({
      color: COLORS.CLOTH,
      roughness: 0.9,
      metalness: 0.0
    })
    
    const clothMesh = new THREE.Mesh(clothGeometry, clothMaterial)
    clothMesh.rotation.x = -Math.PI / 2
    clothMesh.position.y = 0.001  // 稍微高于物理平面
    clothMesh.receiveShadow = true
    
    this.sceneManager.addObject('cloth', clothMesh)
    
    // 创建物理平面
    const physicsBody = this.physicsEngine.createTableBody()
    this.physicsEngine.addBody('table_cloth', physicsBody)
  }
  
  /**
   * 创建库边
   * 注意：库边需要在袋口位置留出空隙，否则球无法入袋
   */
  createCushions() {
    const { TABLE_INNER_WIDTH, TABLE_INNER_HEIGHT, CUSHION_WIDTH, POCKET_RADIUS, COLORS } = SNOOKER_CONSTANTS
    
    const cushionHeight = 0.05  // 库边高度
    const cushionDepth = 0.04   // 库边深度
    
    // 袋口空隙大小：需要足够大让球通过
    const pocketGap = POCKET_RADIUS * 2.5  // 袋口空隙
    
    // 库边位置定义
    // 注意：需要在袋口位置留出空隙
    const cushionConfigs = []
    
    // 长边库边（上下）- z 方向固定，x 方向需要在角袋位置留出空隙
    // 顶库（z正方向）
    // 分成两段：左段和右段，中间在中袋位置不需要空隙（中袋在短边）
    // 但需要在两端（角袋位置）留出空隙
    const topCushionZ = TABLE_INNER_HEIGHT / 2 - CUSHION_WIDTH / 2
    // 顶库左段：从 -TABLE_INNER_WIDTH/2 + CUSHION_WIDTH 到 0
    cushionConfigs.push({
      position: { 
        x: -(TABLE_INNER_WIDTH / 4 - CUSHION_WIDTH),  // 左段中心
        y: cushionHeight / 2, 
        z: topCushionZ 
      },
      size: { 
        x: TABLE_INNER_WIDTH / 2 - CUSHION_WIDTH,  // 左段长度
        y: cushionHeight, 
        z: CUSHION_WIDTH 
      },
      rotation: { x: 0, y: 0, z: 0 }
    })
    // 顶库右段：从 0 到 TABLE_INNER_WIDTH/2 - CUSHION_WIDTH
    cushionConfigs.push({
      position: { 
        x: TABLE_INNER_WIDTH / 4 - CUSHION_WIDTH,  // 右段中心
        y: cushionHeight / 2, 
        z: topCushionZ 
      },
      size: { 
        x: TABLE_INNER_WIDTH / 2 - CUSHION_WIDTH,  // 右段长度
        y: cushionHeight, 
        z: CUSHION_WIDTH 
      },
      rotation: { x: 0, y: 0, z: 0 }
    })
    
    // 底库（z负方向）
    const bottomCushionZ = -TABLE_INNER_HEIGHT / 2 + CUSHION_WIDTH / 2
    // 底库左段
    cushionConfigs.push({
      position: { 
        x: -(TABLE_INNER_WIDTH / 4 - CUSHION_WIDTH),
        y: cushionHeight / 2, 
        z: bottomCushionZ 
      },
      size: { 
        x: TABLE_INNER_WIDTH / 2 - CUSHION_WIDTH,
        y: cushionHeight, 
        z: CUSHION_WIDTH 
      },
      rotation: { x: 0, y: 0, z: 0 }
    })
    // 底库右段
    cushionConfigs.push({
      position: { 
        x: TABLE_INNER_WIDTH / 4 - CUSHION_WIDTH,
        y: cushionHeight / 2, 
        z: bottomCushionZ 
      },
      size: { 
        x: TABLE_INNER_WIDTH / 2 - CUSHION_WIDTH,
        y: cushionHeight, 
        z: CUSHION_WIDTH 
      },
      rotation: { x: 0, y: 0, z: 0 }
    })
    
    // 短边库边（左右）- x 方向固定，z 方向需要在中袋位置留出空隙
    // 右库（x正方向）
    const rightCushionX = TABLE_INNER_WIDTH / 2 - CUSHION_WIDTH / 2
    // 计算每段的长度：(TABLE_INNER_HEIGHT - pocketGap) / 2
    const sideCushionLength = (TABLE_INNER_HEIGHT - pocketGap) / 2
    // 右库上段：z 从 pocketGap/2 到 TABLE_INNER_HEIGHT/2 - CUSHION_WIDTH
    cushionConfigs.push({
      position: { 
        x: rightCushionX, 
        y: cushionHeight / 2, 
        z: (TABLE_INNER_HEIGHT / 2 + pocketGap / 2) / 2  // 上段中心
      },
      size: { 
        x: CUSHION_WIDTH, 
        y: cushionHeight, 
        z: sideCushionLength 
      },
      rotation: { x: 0, y: 0, z: 0 }
    })
    // 右库下段：z 从 -TABLE_INNER_HEIGHT/2 + CUSHION_WIDTH 到 -pocketGap/2
    cushionConfigs.push({
      position: { 
        x: rightCushionX, 
        y: cushionHeight / 2, 
        z: -(TABLE_INNER_HEIGHT / 2 + pocketGap / 2) / 2  // 下段中心
      },
      size: { 
        x: CUSHION_WIDTH, 
        y: cushionHeight, 
        z: sideCushionLength 
      },
      rotation: { x: 0, y: 0, z: 0 }
    })
    
    // 左库（x负方向）
    const leftCushionX = -TABLE_INNER_WIDTH / 2 + CUSHION_WIDTH / 2
    // 左库上段
    cushionConfigs.push({
      position: { 
        x: leftCushionX, 
        y: cushionHeight / 2, 
        z: (TABLE_INNER_HEIGHT / 2 + pocketGap / 2) / 2
      },
      size: { 
        x: CUSHION_WIDTH, 
        y: cushionHeight, 
        z: sideCushionLength 
      },
      rotation: { x: 0, y: 0, z: 0 }
    })
    // 左库下段
    cushionConfigs.push({
      position: { 
        x: leftCushionX, 
        y: cushionHeight / 2, 
        z: -(TABLE_INNER_HEIGHT / 2 + pocketGap / 2) / 2
      },
      size: { 
        x: CUSHION_WIDTH, 
        y: cushionHeight, 
        z: sideCushionLength 
      },
      rotation: { x: 0, y: 0, z: 0 }
    })
    
    const cushionMaterial = new THREE.MeshStandardMaterial({
      color: COLORS.CUSHION,
      roughness: 0.4,
      metalness: 0.1
    })
    
    cushionConfigs.forEach((config, index) => {
      // 创建视觉模型
      const geometry = new THREE.BoxGeometry(
        config.size.x,
        config.size.y,
        config.size.z
      )
      
      const mesh = new THREE.Mesh(geometry, cushionMaterial)
      mesh.position.set(
        config.position.x,
        config.position.y,
        config.position.z
      )
      mesh.castShadow = true
      mesh.receiveShadow = true
      
      this.sceneManager.addObject(`cushion_${index}`, mesh)
      this.cushions.push(mesh)
      
      // 创建物理体
      const physicsBody = this.physicsEngine.createCushionBody(
        config.position,
        config.size,
        config.rotation
      )
      this.physicsEngine.addBody(`cushion_${index}`, physicsBody)
    })
  }
  
  /**
   * 创建袋口
   */
  createPockets() {
    const { TABLE_INNER_WIDTH, TABLE_INNER_HEIGHT, POCKET_RADIUS, COLORS } = SNOOKER_CONSTANTS
    
    // 6个袋口位置
    const pocketPositions = [
      // 四个角袋
      { x: TABLE_INNER_WIDTH / 2, z: TABLE_INNER_HEIGHT / 2 },
      { x: -TABLE_INNER_WIDTH / 2, z: TABLE_INNER_HEIGHT / 2 },
      { x: TABLE_INNER_WIDTH / 2, z: -TABLE_INNER_HEIGHT / 2 },
      { x: -TABLE_INNER_WIDTH / 2, z: -TABLE_INNER_HEIGHT / 2 },
      // 两个中袋
      { x: TABLE_INNER_WIDTH / 2, z: 0 },
      { x: -TABLE_INNER_WIDTH / 2, z: 0 }
    ]
    
    pocketPositions.forEach((pos, index) => {
      // 使用一个"洞"的视觉效果：
      // 1. 黑色圆形（看起来是敞开的洞）- 位于台呢下方
      // 2. 金属边框 - 位于台呢上方
      // 3. 凹陷的内部效果
      
      // 创建一个凹陷的圆柱体（袋口的洞）
      const holeDepth = 0.15  // 洞的深度
      const holeRadius = POCKET_RADIUS * 0.85  // 洞口半径
      
      // 1. 黑色圆形平面（洞口）- 位于台呢下方，看起来像真正的洞
      // 台呢在 y=0.001，洞口在 y=0，这样从视觉上台呢在洞口位置是"缺失"的
      const holeGeometry = new THREE.CircleGeometry(holeRadius, 32)
      const holeMaterial = new THREE.MeshBasicMaterial({
        color: 0x000000,  // 纯黑色，表示洞
        side: THREE.DoubleSide
      })
      const holeMesh = new THREE.Mesh(holeGeometry, holeMaterial)
      holeMesh.rotation.x = -Math.PI / 2
      holeMesh.position.set(pos.x, 0, pos.z)  // 位于台呢下方（台呢在 y=0.001）
      
      // 2. 袋口边框（金属质感的圆环）
      const ringOuterRadius = POCKET_RADIUS * 1.2
      const ringInnerRadius = holeRadius
      const ringGeometry = new THREE.RingGeometry(
        ringInnerRadius,
        ringOuterRadius,
        32
      )
      const ringMaterial = new THREE.MeshStandardMaterial({
        color: 0x3a3a3a,  // 深灰色金属质感
        roughness: 0.2,
        metalness: 0.9
      })
      const ringMesh = new THREE.Mesh(ringGeometry, ringMaterial)
      ringMesh.rotation.x = -Math.PI / 2
      ringMesh.position.set(pos.x, 0.002, pos.z)  // 稍微高于台呢
      
      // 3. 创建一个凹陷的圆柱体视觉效果（洞的内部）
      // 使用一个黑色圆柱体来表示深度
      const innerCylinderGeometry = new THREE.CylinderGeometry(
        holeRadius * 0.95,  // 顶部半径
        holeRadius * 0.7,   // 底部半径（稍微小一点，增加深度感）
        holeDepth,           // 高度
        32,                   // 分段
        1,                    // 高度分段
        true                  // 开放底部
      )
      const innerCylinderMaterial = new THREE.MeshBasicMaterial({
        color: 0x020202,  // 非常深的黑色
        transparent: false,
        side: THREE.BackSide  // 只渲染内部
      })
      const innerCylinderMesh = new THREE.Mesh(innerCylinderGeometry, innerCylinderMaterial)
      // 位置：向下凹陷
      innerCylinderMesh.position.set(pos.x, -holeDepth / 2, pos.z)
      
      // 将所有部件添加到场景
      this.sceneManager.addObject(`pocket_hole_${index}`, holeMesh)
      this.sceneManager.addObject(`pocket_ring_${index}`, ringMesh)
      this.sceneManager.addObject(`pocket_inner_${index}`, innerCylinderMesh)
      
      this.pockets.push({
        position: pos,
        radius: POCKET_RADIUS,
        meshes: {
          hole: holeMesh,
          ring: ringMesh,
          inner: innerCylinderMesh
        }
      })
    })
  }
  
  /**
   * 创建标记线（开球线、D区等）
   */
  createMarkings() {
    const { TABLE_INNER_WIDTH, TABLE_INNER_HEIGHT, COLORS } = SNOOKER_CONSTANTS
    
    const lineMaterial = new THREE.LineBasicMaterial({
      color: 0xffffff,
      opacity: 0.3,
      transparent: true
    })
    
    // 开球线（距离底库292mm处）
    const lineY = -1.0  // 开球线位置
    const lineGeometry = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(-TABLE_INNER_HEIGHT / 2 + 0.1, 0.003, lineY),
      new THREE.Vector3(TABLE_INNER_HEIGHT / 2 - 0.1, 0.003, lineY)
    ])
    
    // 注意：需要调整坐标系统，这里可能需要交换x和z
    // 重新定义：x轴为球台长度方向，z轴为宽度方向
    const baulkLineX = -1.0  // 开球线位置（距离底库）
    const dZoneRadius = 0.292  // D区半径
    
    // 开球线（垂直于x轴的线）
    const baulkLineGeometry = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(baulkLineX, 0.003, -TABLE_INNER_HEIGHT / 2 + 0.1),
      new THREE.Vector3(baulkLineX, 0.003, TABLE_INNER_HEIGHT / 2 - 0.1)
    ])
    
    const baulkLine = new THREE.Line(baulkLineGeometry, lineMaterial)
    this.sceneManager.addObject('baulk_line', baulkLine)
    
    // D区（半圆）
    const dZonePoints = []
    for (let angle = -Math.PI / 2; angle <= Math.PI / 2; angle += 0.1) {
      dZonePoints.push(new THREE.Vector3(
        baulkLineX + Math.cos(angle) * dZoneRadius,
        0.003,
        Math.sin(angle) * dZoneRadius
      ))
    }
    
    const dZoneGeometry = new THREE.BufferGeometry().setFromPoints(dZonePoints)
    const dZoneLine = new THREE.Line(dZoneGeometry, lineMaterial)
    this.sceneManager.addObject('d_zone', dZoneLine)
  }
  
  /**
   * 创建物理边界
   */
  createPhysicsBoundaries() {
    const { TABLE_INNER_WIDTH, TABLE_INNER_HEIGHT, POCKET_RADIUS } = SNOOKER_CONSTANTS
    
    // 创建更高的边界墙，防止球飞出桌台
    // 这些墙比库边高，作为额外的防护
    const wallHeight = 0.3  // 墙的高度，远高于库边
    const wallThickness = 0.05  // 墙的厚度
    
    // 计算边界位置（在库边外侧）
    const boundaryOffset = 0.02  // 相对于内沿的偏移
    
    // 四个边界墙的配置
    const wallConfigs = [
      // 长边墙（上下）
      {
        position: { 
          x: 0, 
          y: wallHeight / 2, 
          z: TABLE_INNER_HEIGHT / 2 + boundaryOffset 
        },
        size: { 
          x: TABLE_INNER_WIDTH + wallThickness * 2, 
          y: wallHeight, 
          z: wallThickness 
        },
        rotation: { x: 0, y: 0, z: 0 }
      },
      {
        position: { 
          x: 0, 
          y: wallHeight / 2, 
          z: -TABLE_INNER_HEIGHT / 2 - boundaryOffset 
        },
        size: { 
          x: TABLE_INNER_WIDTH + wallThickness * 2, 
          y: wallHeight, 
          z: wallThickness 
        },
        rotation: { x: 0, y: 0, z: 0 }
      },
      // 短边墙（左右）
      {
        position: { 
          x: TABLE_INNER_WIDTH / 2 + boundaryOffset, 
          y: wallHeight / 2, 
          z: 0 
        },
        size: { 
          x: wallThickness, 
          y: wallHeight, 
          z: TABLE_INNER_HEIGHT + wallThickness * 2 
        },
        rotation: { x: 0, y: 0, z: 0 }
      },
      {
        position: { 
          x: -TABLE_INNER_WIDTH / 2 - boundaryOffset, 
          y: wallHeight / 2, 
          z: 0 
        },
        size: { 
          x: wallThickness, 
          y: wallHeight, 
          z: TABLE_INNER_HEIGHT + wallThickness * 2 
        },
        rotation: { x: 0, y: 0, z: 0 }
      }
    ]
    
    // 创建边界墙的物理体（不创建视觉模型，因为它们是"隐形墙"）
    wallConfigs.forEach((config, index) => {
      const physicsBody = this.physicsEngine.createCushionBody(
        config.position,
        config.size,
        config.rotation
      )
      // 使用与库边相同的材料特性
      this.physicsEngine.addBody(`boundary_wall_${index}`, physicsBody)
    })
    
    // 注意：袋口的物理检测通常在游戏逻辑中处理
    // 因为需要检测球是否进入袋口半径范围内
  }
  
  /**
   * 检查球是否入袋
   */
  checkPocket(ballPosition) {
    for (const pocket of this.pockets) {
      const dx = ballPosition.x - pocket.position.x
      const dz = ballPosition.z - pocket.position.z
      const distance = Math.sqrt(dx * dx + dz * dz)
      
      if (distance < pocket.radius) {
        return true  // 入袋
      }
    }
    return false
  }
  
  /**
   * 获取袋口位置
   */
  getPockets() {
    return this.pockets
  }
}
