export class ScoreSystem {
  constructor() {
    // 玩家分数
    this.scores = {
      player1: 0,
      player2: 0
    }
    
    // 当前玩家
    this.currentPlayer = 'player1'
    
    // 当前单杆得分
    this.breakScore = 0
    
    // 当前应该击打的球类型
    this.currentBallType = 'red'  // 'red', 'color', 'free'
    
    // 彩球是否需要重置
    this.colorBallsNeedReset = false
    
    // 剩余红球数量
    this.remainingRedBalls = 15
    
    // 已入袋的彩球（用于重置）
    this.pocketedColors = new Set()
    
    // 彩球分数映射
    this.colorScores = {
      yellow: 2,
      green: 3,
      brown: 4,
      blue: 5,
      pink: 6,
      black: 7
    }
    
    // 犯规罚分
    this.foulPenalties = {
      minimum: 4,
      red: 4,
      yellow: 4,
      green: 4,
      brown: 4,
      blue: 5,
      pink: 6,
      black: 7
    }
  }
  
  /**
   * 重置计分系统
   */
  reset() {
    this.scores = {
      player1: 0,
      player2: 0
    }
    this.currentPlayer = 'player1'
    this.breakScore = 0
    this.currentBallType = 'red'
    this.colorBallsNeedReset = false
    this.remainingRedBalls = 15
    this.pocketedColors.clear()
  }
  
  /**
   * 球入袋处理
   * @param {string} ballType - 球的类型
   * @param {boolean} isCueBall - 是否是母球
   * @returns {Object} 结果信息
   */
  onBallPocketed(ballType, isCueBall = false) {
    const result = {
      valid: true,
      foul: false,
      foulType: null,
      penalty: 0,
      scoreAdded: 0,
      switchPlayer: false,
      message: ''
    }
    
    // 检查是否是母球入袋
    if (isCueBall) {
      result.foul = true
      result.foulType = 'cue_ball_pocketed'
      result.penalty = 4
      result.message = '母球入袋！罚4分'
      result.switchPlayer = true
      
      // 给对方加罚分
      this.addPenalty(result.penalty)
      
      return result
    }
    
    // 红球入袋
    if (ballType === 'red') {
      if (this.currentBallType === 'red') {
        // 正确击打红球
        const score = 1
        this.breakScore += score
        this.addScore(score)
        result.scoreAdded = score
        this.remainingRedBalls--
        
        // 切换到需要击打彩球
        this.currentBallType = 'color'
        result.message = `红球入袋！+${score}分`
      } else {
        // 犯规：应该击打彩球却打进了红球
        result.foul = true
        result.foulType = 'wrong_ball'
        result.penalty = 4
        result.message = '犯规！应该击打彩球'
        result.switchPlayer = true
        
        this.addPenalty(result.penalty)
        result.valid = false
      }
      return result
    }
    
    // 彩球入袋
    if (this.colorScores[ballType]) {
      const score = this.colorScores[ballType]
      
      if (this.currentBallType === 'color') {
        // 正确击打彩球（红球之后）
        this.breakScore += score
        this.addScore(score)
        result.scoreAdded = score
        
        // 记录入袋的彩球
        this.pocketedColors.add(ballType)
        
        if (this.remainingRedBalls > 0) {
          // 还有红球，切换回击打红球
          this.currentBallType = 'red'
          result.message = `${this.getColorName(ballType)}入袋！+${score}分，请继续击打红球`
        } else {
          // 没有红球了，按顺序击打彩球
          this.currentBallType = 'free'  // 自由击打，但需要按顺序
          result.message = `${this.getColorName(ballType)}入袋！+${score}分`
        }
      } else if (this.currentBallType === 'red') {
        // 犯规：应该击打红球却打进了彩球
        result.foul = true
        result.foulType = 'wrong_ball'
        result.penalty = Math.max(4, score)
        result.message = `犯规！应该击打红球，却打进了${this.getColorName(ballType)}`
        result.switchPlayer = true
        
        this.addPenalty(result.penalty)
        result.valid = false
      } else if (this.currentBallType === 'free') {
        // 清彩阶段
        // 检查是否按正确顺序击打
        const colorOrder = ['yellow', 'green', 'brown', 'blue', 'pink', 'black']
        const expectedIndex = 6 - Object.keys(this.colorScores).filter(
          c => !this.pocketedColors.has(c)
        ).length
        
        if (colorOrder.indexOf(ballType) === expectedIndex) {
          // 正确顺序
          this.breakScore += score
          this.addScore(score)
          result.scoreAdded = score
          this.pocketedColors.add(ballType)
          result.message = `${this.getColorName(ballType)}入袋！+${score}分`
        } else {
          // 犯规：顺序错误
          result.foul = true
          result.foulType = 'wrong_color_order'
          result.penalty = Math.max(4, score)
          result.message = `犯规！彩球顺序错误`
          result.switchPlayer = true
          
          this.addPenalty(result.penalty)
          result.valid = false
        }
      }
      return result
    }
    
    return result
  }
  
  /**
   * 击球结束处理
   * @param {boolean} hasValidShot - 是否有有效进球
   * @param {boolean} isFoul - 是否犯规
   */
  onShotEnd(hasValidShot, isFoul = false) {
    if (isFoul || !hasValidShot) {
      // 犯规或没有进球，切换玩家
      this.breakScore = 0
      this.switchPlayer()
    }
    
    // 重置彩球（如果需要）
    if (this.colorBallsNeedReset) {
      this.colorBallsNeedReset = false
      return { resetColors: true, colorsToReset: Array.from(this.pocketedColors) }
    }
    
    return { resetColors: false }
  }
  
  /**
   * 添加分数给当前玩家
   */
  addScore(score) {
    this.scores[this.currentPlayer] += score
  }
  
  /**
   * 添加罚分给对方玩家
   */
  addPenalty(penalty) {
    const otherPlayer = this.currentPlayer === 'player1' ? 'player2' : 'player1'
    this.scores[otherPlayer] += penalty
  }
  
  /**
   * 切换玩家
   */
  switchPlayer() {
    this.currentPlayer = this.currentPlayer === 'player1' ? 'player2' : 'player1'
    this.breakScore = 0
  }
  
  /**
   * 获取彩球的中文名称
   */
  getColorName(ballType) {
    const names = {
      yellow: '黄球',
      green: '绿球',
      brown: '咖啡球',
      blue: '蓝球',
      pink: '粉球',
      black: '黑球'
    }
    return names[ballType] || ballType
  }
  
  /**
   * 获取当前分数
   */
  getScores() {
    return { ...this.scores }
  }
  
  /**
   * 获取单杆得分
   */
  getBreakScore() {
    return this.breakScore
  }
  
  /**
   * 获取当前应该击打的球类型
   */
  getCurrentBallType() {
    return this.currentBallType
  }
  
  /**
   * 获取剩余红球数量
   */
  getRemainingRedBalls() {
    return this.remainingRedBalls
  }
  
  /**
   * 获取当前玩家
   */
  getCurrentPlayer() {
    return this.currentPlayer
  }
  
  /**
   * 检查是否应该击打彩球
   */
  shouldHitColor() {
    return this.currentBallType === 'color'
  }
  
  /**
   * 检查是否处于清彩阶段
   */
  isColorClearancePhase() {
    return this.remainingRedBalls === 0
  }
  
  /**
   * 获取台面上剩余分数
   */
  getRemainingPoints() {
    let points = 0
    
    // 红球分数
    points += this.remainingRedBalls * (1 + 7)  // 1红+1黑
    
    // 彩球分数
    const colorOrder = ['yellow', 'green', 'brown', 'blue', 'pink', 'black']
    for (const color of colorOrder) {
      if (!this.pocketedColors.has(color)) {
        points += this.colorScores[color]
      }
    }
    
    return points
  }
  
  /**
   * 检查是否超分
   */
  isSnookerNeeded() {
    const currentScore = this.scores[this.currentPlayer]
    const otherScore = this.scores[this.currentPlayer === 'player1' ? 'player2' : 'player1']
    const remaining = this.getRemainingPoints()
    
    return currentScore + remaining < otherScore
  }
}

/**
 * 斯诺克计分规则说明：
 * 
 * 1. 基本规则：
 *    - 选手需要交替击打红球和彩球
 *    - 每打进一颗红球（1分），必须选择击打一颗彩球
 *    - 彩球入袋后需要重置到原来位置（还有红球时）
 *    - 当红球全部入袋后，按顺序击打彩球：黄(2)、绿(3)、棕(4)、蓝(5)、粉(6)、黑(7)
 * 
 * 2. 犯规规则：
 *    - 母球入袋：罚4分
 *    - 击打错误的球：至少罚4分，按目标球分值计算
 *    - 未击中任何球：罚4分
 *    - 彩球顺序错误（清彩阶段）：按目标球分值罚分
 * 
 * 3. 单杆得分：
 *    - 单杆最高分：147分（15红15黑 + 清彩27分）
 *    - 单杆最低分：需要根据实际情况
 * 
 * 4. 胜负判定：
 *    - 所有球入袋后，得分高者获胜
 *    - 如果一方超分（领先分数大于剩余分数），另一方需要做斯诺克
 */
