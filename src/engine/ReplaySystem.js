export class ReplaySystem {
  constructor() {
    // 当前录制的回放数据
    this.currentReplay = null
    
    // 已保存的回放列表
    this.savedReplays = []
    
    // 回放状态
    this.isPlaying = false
    this.isRecording = false
    
    // 回放时间线
    this.playbackTime = 0
    this.playbackFrameIndex = 0
    this.playbackSpeed = 1.0
    
    // 帧数据格式：
    // {
    //   timestamp: number,
    //   frame: number,
    //   balls: {
    //     [ballId]: {
    //       position: {x, y, z},
    //       rotation: {x, y, z, w},
    //       velocity: {x, y, z},
    //       angularVelocity: {x, y, z},
    //       isPocketed: boolean,
    //       isVisible: boolean
    //     }
    //   },
    //   cue: {
    //     position: {x, y, z},
    //     rotation: {x, y, z},
    //     aimDirection: {x, y, z},
    //     power: number,
    //     spinType: string
    //   },
    //   events: [
    //     { type: 'pocket', ballType: 'red', position: {...} },
    //     { type: 'collision', ball1: 'red', ball2: 'cue', position: {...} },
    //     { type: 'shot_start', power: 50, spinType: 'none' },
    //     { type: 'shot_end' }
    //   ]
    // }
    
    // 回放元数据
    this.currentMetadata = {
      id: null,
      timestamp: null,
      duration: 0,
      frameCount: 0,
      score: 0,
      description: ''
    }
  }
  
  /**
   * 开始录制
   */
  startRecording() {
    this.currentReplay = {
      metadata: {
        id: this.generateId(),
        timestamp: Date.now(),
        duration: 0,
        frameCount: 0,
        score: 0,
        description: ''
      },
      frames: [],
      initialState: null  // 初始状态（用于重置）
    }
    
    this.isRecording = true
    this.playbackTime = 0
    
    return this.currentReplay.metadata.id
  }
  
  /**
   * 记录初始状态
   */
  recordInitialState(state) {
    if (this.currentReplay && this.isRecording) {
      this.currentReplay.initialState = JSON.parse(JSON.stringify(state))
    }
  }
  
  /**
   * 记录一帧数据
   */
  recordFrame(gameState, deltaTime) {
    if (!this.isRecording || !this.currentReplay) return
    
    const frame = {
      timestamp: this.playbackTime,
      frame: this.currentReplay.frames.length,
      balls: {},
      cue: null,
      events: []
    }
    
    // 记录球的状态
    if (gameState.balls) {
      for (const [ballId, ball] of Object.entries(gameState.balls)) {
        frame.balls[ballId] = {
          position: { ...ball.position },
          rotation: { ...ball.quaternion },  // 使用 quaternion 而不是 rotation
          velocity: { ...ball.velocity },
          angularVelocity: { ...ball.angularVelocity },
          isPocketed: ball.isPocketed,
          isVisible: ball.isVisible
        }
      }
    }
    
    // 记录球杆状态
    if (gameState.cue) {
      frame.cue = {
        position: { ...gameState.cue.position },
        rotation: { ...gameState.cue.rotation },
        aimDirection: { ...gameState.cue.aimDirection },
        power: gameState.cue.power,
        spinType: gameState.cue.spinType
      }
    }
    
    // 记录事件
    if (gameState.events && gameState.events.length > 0) {
      frame.events = [...gameState.events]
    }
    
    this.currentReplay.frames.push(frame)
    this.currentReplay.metadata.frameCount = this.currentReplay.frames.length
    this.playbackTime += deltaTime
    
    // 清空已处理的事件
    if (gameState.events) {
      gameState.events.length = 0
    }
  }
  
  /**
   * 停止录制
   */
  stopRecording(finalScore = 0, description = '') {
    if (!this.isRecording || !this.currentReplay) return null
    
    this.isRecording = false
    this.currentReplay.metadata.duration = this.playbackTime
    this.currentReplay.metadata.score = finalScore
    this.currentReplay.metadata.description = description
    
    // 保存到回放列表
    const replay = {
      ...this.currentReplay
    }
    this.savedReplays.push(replay)
    
    const id = this.currentReplay.metadata.id
    this.currentReplay = null
    
    return { id, replay }
  }
  
  /**
   * 开始播放回放
   */
  startPlayback(replayData) {
    if (!replayData || !replayData.frames || replayData.frames.length === 0) {
      return false
    }
    
    this.currentReplay = replayData
    this.isPlaying = true
    this.playbackTime = 0
    this.playbackFrameIndex = 0
    
    return true
  }
  
  /**
   * 停止播放
   */
  stopPlayback() {
    this.isPlaying = false
    this.currentReplay = null
    this.playbackTime = 0
    this.playbackFrameIndex = 0
  }
  
  /**
   * 更新回放（每帧调用）
   * 返回当前应该应用的帧数据
   */
  updatePlayback(deltaTime) {
    if (!this.isPlaying || !this.currentReplay) {
      return null
    }
    
    // 更新时间
    this.playbackTime += deltaTime * this.playbackSpeed
    
    const frames = this.currentReplay.frames
    
    // 找到当前时间对应的帧
    while (this.playbackFrameIndex < frames.length - 1) {
      const nextFrame = frames[this.playbackFrameIndex + 1]
      if (this.playbackTime >= nextFrame.timestamp) {
        this.playbackFrameIndex++
      } else {
        break
      }
    }
    
    // 检查是否播放结束
    if (this.playbackFrameIndex >= frames.length - 1) {
      // 检查是否应该循环或停止
      const lastFrame = frames[frames.length - 1]
      if (this.playbackTime >= lastFrame.timestamp + 1.0) {
        // 播放结束后等待1秒，然后停止
        this.isPlaying = false
        return { ended: true }
      }
    }
    
    // 获取当前帧和下一帧进行插值
    const currentFrame = frames[this.playbackFrameIndex]
    const nextFrame = frames[this.playbackFrameIndex + 1] || currentFrame
    
    // 计算插值因子
    let t = 0
    if (nextFrame !== currentFrame) {
      const frameDuration = nextFrame.timestamp - currentFrame.timestamp
      const elapsed = this.playbackTime - currentFrame.timestamp
      t = Math.min(1, elapsed / frameDuration)
    }
    
    // 插值计算当前状态
    const interpolatedState = this.interpolateFrames(currentFrame, nextFrame, t)
    
    return {
      ...interpolatedState,
      frameIndex: this.playbackFrameIndex,
      progress: this.playbackTime / this.currentReplay.metadata.duration
    }
  }
  
  /**
   * 插值两帧之间的状态
   */
  interpolateFrames(frame1, frame2, t) {
    const result = {
      balls: {},
      cue: null,
      events: []
    }
    
    // 插值球的状态
    const allBallIds = new Set([
      ...Object.keys(frame1.balls),
      ...Object.keys(frame2.balls)
    ])
    
    for (const ballId of allBallIds) {
      const ball1 = frame1.balls[ballId]
      const ball2 = frame2.balls[ballId]
      
      if (ball1 && ball2) {
        result.balls[ballId] = {
          position: this.lerpVector(ball1.position, ball2.position, t),
          rotation: this.slerpQuaternion(ball1.rotation, ball2.rotation, t),
          velocity: this.lerpVector(ball1.velocity, ball2.velocity, t),
          angularVelocity: this.lerpVector(ball1.angularVelocity, ball2.angularVelocity, t),
          isPocketed: t > 0.5 ? ball2.isPocketed : ball1.isPocketed,
          isVisible: t > 0.5 ? ball2.isVisible : ball1.isVisible
        }
      } else if (ball1) {
        result.balls[ballId] = { ...ball1 }
      } else if (ball2) {
        result.balls[ballId] = { ...ball2 }
      }
    }
    
    // 插值球杆状态
    if (frame1.cue && frame2.cue) {
      result.cue = {
        position: this.lerpVector(frame1.cue.position, frame2.cue.position, t),
        rotation: this.lerpVector(frame1.cue.rotation, frame2.cue.rotation, t),
        aimDirection: this.lerpVector(frame1.cue.aimDirection, frame2.cue.aimDirection, t),
        power: this.lerp(frame1.cue.power, frame2.cue.power, t),
        spinType: t > 0.5 ? frame2.cue.spinType : frame1.cue.spinType
      }
    }
    
    // 收集事件（来自当前帧）
    result.events = [...frame1.events]
    
    return result
  }
  
  /**
   * 线性插值数值
   */
  lerp(a, b, t) {
    return a + (b - a) * t
  }
  
  /**
   * 线性插值向量
   */
  lerpVector(v1, v2, t) {
    return {
      x: this.lerp(v1.x, v2.x, t),
      y: this.lerp(v1.y, v2.y, t),
      z: this.lerp(v1.z, v2.z, t)
    }
  }
  
  /**
   * 球面插值四元数（简化版）
   */
  slerpQuaternion(q1, q2, t) {
    // 简化处理，使用线性插值
    return {
      x: this.lerp(q1.x, q2.x, t),
      y: this.lerp(q1.y, q2.y, t),
      z: this.lerp(q1.z, q2.z, t),
      w: this.lerp(q1.w, q2.w, t)
    }
  }
  
  /**
   * 获取所有保存的回放
   */
  getSavedReplays() {
    return [...this.savedReplays]
  }
  
  /**
   * 根据ID获取回放
   */
  getReplayById(id) {
    return this.savedReplays.find(r => r.metadata.id === id)
  }
  
  /**
   * 删除回放
   */
  deleteReplay(id) {
    const index = this.savedReplays.findIndex(r => r.metadata.id === id)
    if (index !== -1) {
      this.savedReplays.splice(index, 1)
      return true
    }
    return false
  }
  
  /**
   * 清空所有回放
   */
  clearAllReplays() {
    this.savedReplays = []
  }
  
  /**
   * 生成唯一ID
   */
  generateId() {
    return 'replay_' + Date.now() + '_' + Math.random().toString(36).substr(2, 9)
  }
  
  /**
   * 导出回放数据（用于保存到文件）
   */
  exportReplay(replay) {
    return JSON.stringify(replay)
  }
  
  /**
   * 导入回放数据
   */
  importReplay(jsonString) {
    try {
      const replay = JSON.parse(jsonString)
      if (replay.metadata && replay.frames) {
        this.savedReplays.push(replay)
        return replay
      }
    } catch (e) {
      console.error('Failed to import replay:', e)
    }
    return null
  }
  
  /**
   * 设置回放速度
   */
  setPlaybackSpeed(speed) {
    this.playbackSpeed = Math.max(0.1, Math.min(5.0, speed))
  }
  
  /**
   * 跳转到指定时间
   */
  seekToTime(time) {
    if (!this.currentReplay) return
    
    this.playbackTime = Math.max(0, Math.min(this.currentReplay.metadata.duration, time))
    
    // 更新帧索引
    const frames = this.currentReplay.frames
    this.playbackFrameIndex = 0
    while (this.playbackFrameIndex < frames.length - 1) {
      if (frames[this.playbackFrameIndex + 1].timestamp <= this.playbackTime) {
        this.playbackFrameIndex++
      } else {
        break
      }
    }
  }
  
  /**
   * 检查是否正在录制
   */
  isRecordingActive() {
    return this.isRecording
  }
  
  /**
   * 检查是否正在播放
   */
  isPlaybackActive() {
    return this.isPlaying
  }
  
  /**
   * 获取当前回放进度
   */
  getPlaybackProgress() {
    if (!this.currentReplay || !this.isPlaying) {
      return 0
    }
    return this.playbackTime / this.currentReplay.metadata.duration
  }
}

/**
 * 回放系统实现说明：
 * 
 * 1. 录制机制：
 *    - 在每帧更新时记录所有球的状态（位置、旋转、速度）
 *    - 记录球杆的状态（位置、方向、力度）
 *    - 记录游戏事件（入袋、碰撞、击球开始/结束）
 *    - 使用时间戳和帧索引构建时间线
 * 
 * 2. 播放机制：
 *    - 根据当前时间找到对应的帧
 *    - 在相邻帧之间进行插值，获得平滑的动画
 *    - 支持不同的播放速度
 *    - 支持跳转到任意时间点
 * 
 * 3. 数据结构：
 *    - metadata: 回放元数据（ID、时间戳、时长、分数等）
 *    - frames: 帧数据数组
 *    - initialState: 初始状态（用于重置）
 * 
 * 4. 优化考虑：
 *    - 只记录状态变化，减少数据量
 *    - 使用压缩算法存储帧数据
 *    - 支持增量保存
 * 
 * 5. 使用方式：
 *    - 游戏开始时调用 startRecording()
 *    - 每帧调用 recordFrame(gameState, deltaTime)
 *    - 游戏结束时调用 stopRecording(score, description)
 *    - 播放时调用 startPlayback(replayData)
 *    - 每帧调用 updatePlayback(deltaTime) 获取当前状态
 */
