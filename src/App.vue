<template>
  <div class="app">
    <!-- 游戏画布 -->
    <div ref="canvasContainer" class="canvas-container"></div>
    
    <!-- UI 界面 -->
    <div class="ui-container" v-if="!isLoading">
      <!-- 顶部栏：分数显示 -->
      <div class="top-bar">
        <div class="score-board">
          <div class="player-score" :class="{ active: currentPlayer === 'player1' }">
            <div class="player-name">玩家 1</div>
            <div class="score">{{ scores.player1 }}</div>
          </div>
          <div class="break-score">
            <div class="label">单杆得分</div>
            <div class="score">{{ breakScore }}</div>
          </div>
          <div class="player-score" :class="{ active: currentPlayer === 'player2' }">
            <div class="player-name">玩家 2</div>
            <div class="score">{{ scores.player2 }}</div>
          </div>
        </div>
      </div>
      
      <!-- 控制栏：力度、杆法、击球按钮 -->
      <div class="control-bar" v-if="!isPlaying && !isReplaying">
        <div class="control-group">
          <div class="control-label">力度</div>
          <input 
            type="range" 
            v-model="power" 
            min="0" 
            max="100" 
            class="slider"
          />
          <div class="control-value">{{ power }}%</div>
        </div>
        
        <div class="control-group">
          <div class="control-label">杆法</div>
          <div class="spin-controls">
            <button 
              v-for="spin in spinOptions" 
              :key="spin.value"
              :class="['spin-btn', { active: selectedSpin === spin.value }]"
              @click="selectSpin(spin.value)"
            >
              {{ spin.label }}
            </button>
          </div>
        </div>
        
        <button type="button" class="shot-btn" @click="executeShot">
          击球
        </button>
      </div>
      
      <!-- 回放控制栏 -->
      <div class="replay-bar" v-if="isReplaying">
        <div class="replay-info">正在回放精彩击球...</div>
        <button class="btn" @click="stopReplay">停止回放</button>
      </div>
      
      <!-- 底部操作栏 -->
      <div class="bottom-bar">
        <div class="action-buttons">
          <button class="btn" @click="resetGame">重置球台</button>
          <button class="btn" @click="saveCurrentReplay" v-if="canSaveReplay">保存回放</button>
          <button class="btn" @click="showReplayModal = true">回放列表</button>
          <button class="btn" @click="toggleCameraView">切换视角</button>
        </div>
        
        <!-- 游戏状态信息 -->
        <div class="game-status">
          <div class="status-item">
            <span class="label">当前目标:</span>
            <span class="value" :style="{ color: getCurrentBallColor() }">{{ currentBallType }}</span>
          </div>
          <div class="status-item">
            <span class="label">剩余红球:</span>
            <span class="value">{{ remainingReds }}</span>
          </div>
          <div class="status-item" v-if="!isPlaying && !isReplaying">
            <span class="label">杆法:</span>
            <span class="value" :style="{ color: getSpinColor() }">{{ getSpinLabel() }}</span>
          </div>
          <div class="status-item" v-if="!isPlaying && !isReplaying">
            <span class="label">瞄准:</span>
            <span class="value" :class="{ 'status-locked': isAimLocked }">
              {{ isAimLocked ? '已锁定 🔒' : '可调整 🔓' }}
              <span class="hint"> (空格锁定/解锁, 回车击球)</span>
            </span>
          </div>
        </div>
      </div>
    </div>
    
    <!-- 加载提示 -->
    <div class="loading-overlay" v-if="isLoading">
      <div class="loading-content">
        <div class="spinner"></div>
        <div class="loading-text">正在加载 3D 斯诺克台球模拟器...</div>
      </div>
    </div>
    
    <!-- 回放列表模态框 -->
    <div class="modal-overlay" v-if="showReplayModal" @click.self="showReplayModal = false">
      <div class="modal">
        <div class="modal-header">
          <h3>精彩击球回放</h3>
          <button class="close-btn" @click="showReplayModal = false">&times;</button>
        </div>
        <div class="modal-body">
          <div 
            v-for="(replay, index) in savedReplays" 
            :key="index"
            class="replay-item"
            @click="playSelectedReplay(index)"
          >
            <div class="replay-info">
              <div class="replay-name">击球 #{{ index + 1 }}</div>
              <div class="replay-score">得分: {{ replay.metadata?.score || 0 }}</div>
            </div>
            <button class="play-btn" @click.stop="playSelectedReplay(index)">▶</button>
          </div>
          <div v-if="savedReplays.length === 0" class="no-replays">
            暂无回放记录，完成精彩击球后点击"保存回放"
          </div>
        </div>
      </div>
    </div>
    
    <!-- 消息提示 -->
    <div class="toast" v-if="showToast" :class="toastType">
      {{ toastMessage }}
    </div>
  </div>
</template>

<script setup>
import { ref, reactive, computed, onMounted, onUnmounted, nextTick } from 'vue'
import { GameEngine } from './engine/GameEngine'

// 状态管理
const canvasContainer = ref(null)
const isLoading = ref(true)
const isPlaying = ref(false)
const isReplaying = ref(false)
const canSaveReplay = ref(false)
const showReplayModal = ref(false)
const showToast = ref(false)
const toastMessage = ref('')
const toastType = ref('info')

// 游戏控制
const power = ref(50)
const selectedSpin = ref('none')
const spinOptions = [
  { label: '高杆', value: 'top' },
  { label: '中杆', value: 'none' },
  { label: '低杆', value: 'bottom' },
  { label: '左塞', value: 'left' },
  { label: '右塞', value: 'right' },
]

// 分数和状态
const scores = reactive({ player1: 0, player2: 0 })
const breakScore = ref(0)
const currentPlayer = ref('player1')
const currentBallType = ref('红球')
const remainingReds = ref(15)
const isAimLocked = ref(false)  // 瞄准锁定状态

// 杆法颜色和标签映射
const spinColorMap = {
  none: '#00ff00',     // 绿色 - 中杆
  top: '#00ffff',       // 青色 - 高杆
  bottom: '#ff00ff',    // 洋红色 - 低杆
  left: '#ffff00',      // 黄色 - 左塞
  right: '#ff8800'      // 橙色 - 右塞
}

const spinLabelMap = {
  none: '中杆',
  top: '高杆',
  bottom: '低杆',
  left: '左塞',
  right: '右塞'
}

// 回放
const savedReplays = ref([])

// 游戏引擎实例
let gameEngine = null
let animationId = null

// 显示消息提示
const showMessage = (message, type = 'info') => {
  toastMessage.value = message
  toastType.value = type
  showToast.value = true
  
  setTimeout(() => {
    showToast.value = false
  }, 3000)
}

// 初始化游戏
const initGame = async () => {
  try {
    await nextTick()
    
    if (canvasContainer.value) {
      console.log('初始化游戏引擎...')
      
      // 创建游戏引擎
      gameEngine = new GameEngine(canvasContainer.value)
      
      // 绑定事件监听器
      setupEventListeners()
      
      // 开始游戏循环
      gameLoop()
      
      isLoading.value = false
      showMessage('3D 斯诺克台球模拟器加载完成！', 'success')
      
      console.log('游戏引擎初始化完成')
    }
  } catch (error) {
    console.error('游戏初始化失败:', error)
    showMessage('游戏初始化失败: ' + error.message, 'error')
    isLoading.value = false
  }
}

// 设置事件监听器
const setupEventListeners = () => {
  if (!gameEngine) return
  
  // 击球开始
  gameEngine.on('shotStart', () => {
    isPlaying.value = true
    canSaveReplay.value = false
    console.log('击球开始')
  })
  
  // 击球结束
  gameEngine.on('shotEnd', (data) => {
    isPlaying.value = false
    canSaveReplay.value = true
    console.log('击球结束:', data)
  })
  
  // 分数更新
  gameEngine.on('scoreUpdate', (newScores) => {
    if (newScores) {
      scores.player1 = newScores.player1 || 0
      scores.player2 = newScores.player2 || 0
    }
  })
  
  // 单杆得分更新
  gameEngine.on('breakScoreUpdate', (score) => {
    breakScore.value = score || 0
  })
  
  // 当前球类型更新
  gameEngine.on('currentBallUpdate', (ballType) => {
    currentBallType.value = ballType || '红球'
  })
  
  // 剩余红球更新
  gameEngine.on('remainingRedsUpdate', (count) => {
    remainingReds.value = count
  })
  
  // 球入袋事件
  gameEngine.on('ballPocketed', (data) => {
    console.log('球入袋:', data)
    if (data.ballType) {
      const ballNames = {
        red: '红球',
        yellow: '黄球',
        green: '绿球',
        brown: '咖啡球',
        blue: '蓝球',
        pink: '粉球',
        black: '黑球',
        cue: '母球'
      }
      const name = ballNames[data.ballType] || data.ballType
      
      if (data.result?.foul) {
        showMessage(`犯规！${data.result.message}`, 'error')
      } else if (data.result?.scoreAdded > 0) {
        showMessage(`${name}入袋！+${data.result.scoreAdded}分`, 'success')
      }
    }
  })
  
  // 瞄准锁定事件
  gameEngine.on('aimLocked', (data) => {
    isAimLocked.value = true
    showMessage(data.message || '瞄准已锁定（按空格键解锁，按回车键快捷击球）', 'info')
  })
  
  // 瞄准解锁事件
  gameEngine.on('aimUnlocked', (data) => {
    isAimLocked.value = false
    showMessage(data.message || '瞄准已解锁', 'info')
  })
  
  // 快捷击球事件（回车键）
  gameEngine.on('quickShot', () => {
    if (!isPlaying.value && !isReplaying.value) {
      executeShot()
    }
  })
}

// 游戏循环
const gameLoop = () => {
  if (gameEngine) {
    try {
      gameEngine.update()
    } catch (error) {
      console.error('游戏循环错误:', error)
    }
  }
  animationId = requestAnimationFrame(gameLoop)
}

// 执行击球
const executeShot = () => {
  if (isPlaying.value || isReplaying.value || !gameEngine) {
    showMessage('当前无法击球', 'warning')
    return
  }
  
  try {
    gameEngine.shoot(power.value, selectedSpin.value)
    console.log(`击球: 力度=${power.value}%, 杆法=${selectedSpin.value}`)
  } catch (error) {
    console.error('击球失败:', error)
    showMessage('击球失败: ' + error.message, 'error')
  }
}

// 选择杆法
const selectSpin = (spin) => {
  selectedSpin.value = spin
  const spinNames = {
    top: '高杆',
    none: '中杆',
    bottom: '低杆',
    left: '左塞',
    right: '右塞'
  }
  showMessage(`已选择: ${spinNames[spin]}`, 'info')
}

// 重置游戏
const resetGame = () => {
  if (gameEngine) {
    try {
      gameEngine.resetTable()
      scores.player1 = 0
      scores.player2 = 0
      breakScore.value = 0
      currentPlayer.value = 'player1'
      currentBallType.value = '红球'
      remainingReds.value = 15
      canSaveReplay.value = false
      showMessage('球台已重置', 'info')
      console.log('游戏已重置')
    } catch (error) {
      console.error('重置失败:', error)
      showMessage('重置失败: ' + error.message, 'error')
    }
  }
}

// 保存当前回放
const saveCurrentReplay = () => {
  if (!gameEngine || !canSaveReplay.value) {
    showMessage('当前没有可保存的回放', 'warning')
    return
  }
  
  try {
    const replay = gameEngine.saveReplay()
    if (replay) {
      savedReplays.value.push(replay)
      canSaveReplay.value = false
      showMessage('回放已保存！', 'success')
      console.log('回放已保存, 总回放数:', savedReplays.value.length)
    }
  } catch (error) {
    console.error('保存回放失败:', error)
    showMessage('保存失败: ' + error.message, 'error')
  }
}

// 播放选中的回放
const playSelectedReplay = (index) => {
  if (!gameEngine || index < 0 || index >= savedReplays.value.length) {
    return
  }
  
  try {
    const replay = savedReplays.value[index]
    showReplayModal.value = false
    isReplaying.value = true
    
    gameEngine.playReplay(replay, () => {
      isReplaying.value = false
      showMessage('回放完成', 'info')
    })
    
    showMessage('开始回放...', 'info')
  } catch (error) {
    console.error('播放回放失败:', error)
    showMessage('播放失败: ' + error.message, 'error')
    isReplaying.value = false
  }
}

// 停止回放
const stopReplay = () => {
  if (gameEngine) {
    try {
      gameEngine.stopReplay()
      isReplaying.value = false
      showMessage('已停止回放', 'info')
    } catch (error) {
      console.error('停止回放失败:', error)
    }
  }
}

// 切换相机视角
const toggleCameraView = () => {
  if (gameEngine) {
    try {
      gameEngine.toggleCamera()
      showMessage('已切换视角', 'info')
    } catch (error) {
      console.error('切换视角失败:', error)
    }
  }
}

// 获取当前球的颜色
const getCurrentBallColor = () => {
  const colorMap = {
    '红球': '#ff4444',
    '彩球': '#44ff44',
    '黄球': '#ffff00',
    '绿球': '#00ff00',
    '咖啡球': '#8B4513',
    '蓝球': '#4444ff',
    '粉球': '#ff69b4',
    '黑球': '#aaaaaa'
  }
  return colorMap[currentBallType.value] || '#ffffff'
}

// 获取杆法颜色
const getSpinColor = () => {
  return spinColorMap[selectedSpin.value] || spinColorMap.none
}

// 获取杆法标签
const getSpinLabel = () => {
  return spinLabelMap[selectedSpin.value] || spinLabelMap.none
}

// 生命周期
onMounted(() => {
  console.log('组件已挂载，开始初始化游戏...')
  initGame()
})

onUnmounted(() => {
  console.log('组件卸载，清理资源...')
  if (animationId) {
    cancelAnimationFrame(animationId)
  }
  if (gameEngine) {
    try {
      gameEngine.dispose()
    } catch (error) {
      console.error('清理资源失败:', error)
    }
  }
})
</script>

<style scoped>
.app {
  width: 100%;
  height: 100%;
  position: relative;
  overflow: hidden;
  background-color: #0a0a0a;
}

.canvas-container {
  width: 100%;
  height: 100%;
  position: absolute;
  top: 0;
  left: 0;
}

.ui-container {
  position: absolute;
  top: 0;
  left: 0;
  width: 100%;
  height: 100%;
  pointer-events: none;
  z-index: 10;
}

.ui-container > * {
  pointer-events: auto;
}

/* 加载遮罩 */
.loading-overlay {
  position: fixed;
  top: 0;
  left: 0;
  width: 100%;
  height: 100%;
  background: rgba(0, 0, 0, 0.9);
  display: flex;
  justify-content: center;
  align-items: center;
  z-index: 1000;
}

.loading-content {
  text-align: center;
  color: white;
}

.spinner {
  width: 50px;
  height: 50px;
  border: 4px solid rgba(255, 255, 255, 0.3);
  border-top-color: #4CAF50;
  border-radius: 50%;
  animation: spin 1s ease-in-out infinite;
  margin: 0 auto 20px;
}

@keyframes spin {
  to { transform: rotate(360deg); }
}

.loading-text {
  font-size: 18px;
  color: #aaa;
}

/* 顶部栏 */
.top-bar {
  position: absolute;
  top: 20px;
  left: 50%;
  transform: translateX(-50%);
  z-index: 20;
}

.score-board {
  display: flex;
  align-items: center;
  gap: 40px;
  background: rgba(0, 0, 0, 0.8);
  padding: 15px 30px;
  border-radius: 12px;
  border: 1px solid rgba(255, 255, 255, 0.15);
  box-shadow: 0 8px 32px rgba(0, 0, 0, 0.5);
}

.player-score {
  text-align: center;
  padding: 0 15px;
  border-radius: 8px;
  transition: all 0.3s;
}

.player-score.active {
  background: rgba(76, 175, 80, 0.2);
  border: 1px solid rgba(76, 175, 80, 0.5);
}

.player-name {
  color: #aaa;
  font-size: 13px;
  margin-bottom: 6px;
  text-transform: uppercase;
  letter-spacing: 1px;
}

.player-score.active .player-name {
  color: #4CAF50;
}

.break-score {
  text-align: center;
  padding: 0 20px;
  border-left: 1px solid rgba(255, 255, 255, 0.1);
  border-right: 1px solid rgba(255, 255, 255, 0.1);
}

.label {
  color: #888;
  font-size: 12px;
  margin-bottom: 6px;
  text-transform: uppercase;
  letter-spacing: 1px;
}

.score {
  color: #fff;
  font-size: 32px;
  font-weight: bold;
  font-family: 'Arial', sans-serif;
}

/* 控制栏 */
.control-bar {
  position: absolute;
  bottom: 120px;
  left: 50%;
  transform: translateX(-50%);
  display: flex;
  align-items: center;
  gap: 35px;
  background: rgba(0, 0, 0, 0.85);
  padding: 20px 35px;
  border-radius: 15px;
  border: 1px solid rgba(255, 255, 255, 0.15);
  box-shadow: 0 8px 32px rgba(0, 0, 0, 0.5);
}

.control-group {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.control-label {
  color: #fff;
  font-size: 14px;
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 1px;
}

.slider {
  width: 160px;
  height: 8px;
  border-radius: 4px;
  background: linear-gradient(90deg, #333, #555);
  outline: none;
  -webkit-appearance: none;
  cursor: pointer;
}

.slider::-webkit-slider-thumb {
  -webkit-appearance: none;
  width: 22px;
  height: 22px;
  border-radius: 50%;
  background: linear-gradient(135deg, #4CAF50, #45a049);
  cursor: pointer;
  box-shadow: 0 2px 8px rgba(76, 175, 80, 0.5);
  transition: all 0.2s;
}

.slider::-webkit-slider-thumb:hover {
  transform: scale(1.1);
  box-shadow: 0 4px 16px rgba(76, 175, 80, 0.7);
}

.control-value {
  color: #4CAF50;
  font-size: 16px;
  font-weight: bold;
  text-align: center;
  font-family: 'Arial', sans-serif;
}

.spin-controls {
  display: flex;
  gap: 8px;
}

.spin-btn {
  padding: 10px 16px;
  border: 2px solid #444;
  background: linear-gradient(180deg, #2a2a2a, #1a1a1a);
  color: #ccc;
  border-radius: 8px;
  cursor: pointer;
  font-size: 14px;
  font-weight: 500;
  transition: all 0.2s;
}

.spin-btn:hover {
  background: linear-gradient(180deg, #3a3a3a, #2a2a2a);
  border-color: #666;
  color: #fff;
}

.spin-btn.active {
  background: linear-gradient(135deg, #4CAF50, #45a049);
  border-color: #4CAF50;
  color: white;
  box-shadow: 0 4px 16px rgba(76, 175, 80, 0.4);
}

.shot-btn {
  padding: 18px 50px;
  background: linear-gradient(135deg, #ff6b6b, #ee5a24);
  color: white;
  border: none;
  border-radius: 12px;
  font-size: 18px;
  font-weight: bold;
  cursor: pointer;
  transition: all 0.2s;
  box-shadow: 0 6px 20px rgba(238, 90, 36, 0.4);
  text-transform: uppercase;
  letter-spacing: 2px;
  position: relative;
}

.shot-btn:hover {
  transform: translateY(-3px);
  box-shadow: 0 10px 30px rgba(238, 90, 36, 0.6);
}

.shot-btn:active {
  transform: translateY(-1px);
}

.shortcut-hint {
  position: absolute;
  top: 50%;
  right: 15px;
  transform: translateY(-50%);
  font-size: 11px;
  background: rgba(0, 0, 0, 0.3);
  padding: 3px 8px;
  border-radius: 4px;
  opacity: 0.8;
}

/* 回放控制栏 */
.replay-bar {
  position: absolute;
  bottom: 120px;
  left: 50%;
  transform: translateX(-50%);
  display: flex;
  align-items: center;
  gap: 25px;
  background: rgba(0, 0, 0, 0.85);
  padding: 18px 35px;
  border-radius: 12px;
  border: 1px solid rgba(255, 200, 0, 0.3);
}

.replay-info {
  color: #ffd700;
  font-size: 16px;
  font-weight: 500;
}

/* 底部栏 */
.bottom-bar {
  position: absolute;
  bottom: 20px;
  left: 0;
  right: 0;
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 0 30px;
}

.action-buttons {
  display: flex;
  gap: 12px;
}

.btn {
  padding: 12px 24px;
  background: linear-gradient(180deg, rgba(0, 0, 0, 0.7), rgba(0, 0, 0, 0.9));
  color: #fff;
  border: 1px solid rgba(255, 255, 255, 0.2);
  border-radius: 8px;
  cursor: pointer;
  font-size: 14px;
  font-weight: 500;
  transition: all 0.2s;
}

.btn:hover {
  background: linear-gradient(180deg, rgba(255, 255, 255, 0.1), rgba(0, 0, 0, 0.8));
  border-color: rgba(255, 255, 255, 0.35);
  transform: translateY(-1px);
}

.game-status {
  display: flex;
  gap: 35px;
  background: rgba(0, 0, 0, 0.8);
  padding: 12px 28px;
  border-radius: 10px;
  border: 1px solid rgba(255, 255, 255, 0.1);
}

.status-item {
  display: flex;
  gap: 8px;
  align-items: center;
}

.status-item .label {
  color: #888;
  font-size: 14px;
  margin: 0;
}

.status-item .value {
  color: #4CAF50;
  font-size: 16px;
  font-weight: bold;
}

.status-item .value .hint {
  font-size: 12px;
  color: #888;
  font-weight: normal;
}

.status-item .value.status-locked {
  color: #ff9800;
  text-shadow: 0 0 10px rgba(255, 152, 0, 0.5);
}

/* 模态框 */
.modal-overlay {
  position: fixed;
  top: 0;
  left: 0;
  width: 100%;
  height: 100%;
  background: rgba(0, 0, 0, 0.85);
  display: flex;
  justify-content: center;
  align-items: center;
  z-index: 100;
  animation: fadeIn 0.2s ease;
}

@keyframes fadeIn {
  from { opacity: 0; }
  to { opacity: 1; }
}

.modal {
  background: linear-gradient(180deg, #1a1a1a, #0f0f0f);
  border-radius: 16px;
  width: 90%;
  max-width: 550px;
  max-height: 80%;
  overflow: hidden;
  border: 1px solid rgba(255, 255, 255, 0.1);
  box-shadow: 0 20px 60px rgba(0, 0, 0, 0.8);
  animation: slideUp 0.3s ease;
}

@keyframes slideUp {
  from {
    transform: translateY(30px);
    opacity: 0;
  }
  to {
    transform: translateY(0);
    opacity: 1;
  }
}

.modal-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 20px 25px;
  border-bottom: 1px solid rgba(255, 255, 255, 0.08);
}

.modal-header h3 {
  color: #fff;
  margin: 0;
  font-size: 20px;
  font-weight: 600;
}

.close-btn {
  background: none;
  border: none;
  color: #888;
  font-size: 28px;
  cursor: pointer;
  padding: 0;
  line-height: 1;
  transition: color 0.2s;
}

.close-btn:hover {
  color: #fff;
}

.modal-body {
  padding: 20px;
  max-height: 450px;
  overflow-y: auto;
}

.replay-item {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 16px 20px;
  background: linear-gradient(180deg, rgba(255, 255, 255, 0.05), rgba(255, 255, 255, 0.02));
  border-radius: 10px;
  margin-bottom: 10px;
  cursor: pointer;
  transition: all 0.2s;
  border: 1px solid transparent;
}

.replay-item:hover {
  background: linear-gradient(180deg, rgba(76, 175, 80, 0.1), rgba(76, 175, 80, 0.05));
  border-color: rgba(76, 175, 80, 0.3);
  transform: translateX(5px);
}

.replay-info {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.replay-name {
  color: #fff;
  font-weight: 600;
  font-size: 15px;
}

.replay-score {
  color: #4CAF50;
  font-size: 14px;
  font-weight: 500;
}

.play-btn {
  background: linear-gradient(135deg, #4CAF50, #45a049);
  border: none;
  color: white;
  width: 44px;
  height: 44px;
  border-radius: 50%;
  cursor: pointer;
  font-size: 18px;
  display: flex;
  align-items: center;
  justify-content: center;
  transition: all 0.2s;
  box-shadow: 0 4px 12px rgba(76, 175, 80, 0.4);
}

.play-btn:hover {
  transform: scale(1.1);
  box-shadow: 0 6px 20px rgba(76, 175, 80, 0.6);
}

.no-replays {
  color: #666;
  text-align: center;
  padding: 50px 20px;
  font-size: 15px;
  line-height: 1.6;
}

/* 消息提示 */
.toast {
  position: fixed;
  top: 100px;
  left: 50%;
  transform: translateX(-50%);
  padding: 14px 28px;
  border-radius: 10px;
  color: white;
  font-size: 15px;
  font-weight: 500;
  z-index: 200;
  animation: toastIn 0.3s ease;
  box-shadow: 0 8px 32px rgba(0, 0, 0, 0.5);
}

@keyframes toastIn {
  from {
    opacity: 0;
    transform: translateX(-50%) translateY(-10px);
  }
  to {
    opacity: 1;
    transform: translateX(-50%) translateY(0);
  }
}

.toast.success {
  background: linear-gradient(135deg, #4CAF50, #45a049);
}

.toast.error {
  background: linear-gradient(135deg, #f44336, #d32f2f);
}

.toast.warning {
  background: linear-gradient(135deg, #ff9800, #f57c00);
}

.toast.info {
  background: linear-gradient(135deg, #2196F3, #1976D2);
}
</style>
