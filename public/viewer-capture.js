const TEXT = {
  en: {
    group: 'Save the viewer', screenshot: 'Save image', record: 'Record video',
    audio: 'Include playing Orca audio',
    stop: 'Stop recording', recording: 'Recording', finishing: 'Finishing recording…',
    imageDownload: 'Download PNG', videoDownload: 'Download video',
    imageReady: 'PNG ready to save.', videoReady: 'Video ready to save.',
    unavailable: 'Video recording is unavailable in this browser.',
    imageError: 'The image could not be saved.', videoError: 'The video could not be saved.',
    limit: 'The recording reached the browser size limit. The video is ready to save.',
  },
  zh: {
    group: '保存可视化', screenshot: '保存截图', record: '录制视频',
    audio: '包含正在播放的虎鲸声音',
    stop: '停止录制', recording: '正在录制', finishing: '正在生成视频…',
    imageDownload: '下载 PNG', videoDownload: '下载视频',
    imageReady: 'PNG 截图已准备好，可保存到设备。', videoReady: '视频已准备好，可保存到设备。',
    unavailable: '当前浏览器无法录制视频。',
    imageError: '截图保存失败。', videoError: '视频保存失败。',
    limit: '录制达到浏览器大小限制，视频已准备好，可保存到设备。',
  },
};

const FPS = 24;
const VIDEO_LIMIT = 128 * 1024 * 1024;
const VIDEO_TYPES = ['video/mp4', 'video/webm;codecs=vp8', 'video/webm'];
const AUDIO_VIDEO_TYPES = ['video/webm;codecs=vp8,opus', 'video/mp4', 'video/webm'];

function control(tag, id, className) {
  const element = document.createElement(tag);
  if (id) element.id = id;
  if (className) element.className = className;
  if (tag === 'button') element.type = 'button';
  return element;
}

function filename(extension) {
  const local = new Date();
  const date = [local.getFullYear(), local.getMonth() + 1, local.getDate()].map(n => String(n).padStart(2, '0')).join('');
  const time = [local.getHours(), local.getMinutes(), local.getSeconds()].map(n => String(n).padStart(2, '0')).join('');
  return `live-orca-${date}-${time}.${extension}`;
}

function captureCanvas(canvas, maxWidth, maxHeight) {
  const result = document.createElement('canvas');
  const scale = Math.min(1, maxWidth / canvas.width, maxHeight / canvas.height);
  result.width = Math.max(2, Math.floor(canvas.width * scale / 2) * 2);
  result.height = Math.max(2, Math.floor(canvas.height * scale / 2) * 2);
  return result;
}

function composite(canvas, source, overlay, viewport) {
  const context = canvas.getContext('2d', {alpha: false});
  if (!context) throw new Error('Canvas compositing unavailable');
  const w = canvas.width, h = canvas.height;
  const ratio = Math.min(w / source.width, h / source.height);
  const width = source.width * ratio, height = source.height * ratio;
  const x = (w - width) / 2, y = (h - height) / 2;
  const theme = getComputedStyle(viewport);
  context.globalAlpha = 1;
  // The renderer is transparent, so paint the viewing surface before compositing.
  const background = context.createRadialGradient(w * .44, h * .36, 0, w * .44, h * .36, Math.hypot(w, h) * .69);
  background.addColorStop(0, '#1a3c45');
  background.addColorStop(.57, '#102e37');
  background.addColorStop(1, '#0c252f');
  context.fillStyle = theme.backgroundImage === 'none' && theme.backgroundColor !== 'rgba(0, 0, 0, 0)'
    ? theme.backgroundColor : background;
  context.fillRect(0, 0, w, h);
  context.drawImage(source, x, y, width, height);
  if (overlay && !overlay.hidden && overlay.width && overlay.height) {
    const style = getComputedStyle(overlay);
    if (style.display !== 'none' && style.visibility !== 'hidden') {
      context.globalAlpha = Number(style.opacity);
      context.drawImage(overlay, x, y, width, height);
      context.globalAlpha = 1;
    }
  }
}

function recorderFor(stream) {
  const supportsType = typeof MediaRecorder.isTypeSupported === 'function';
  const types = stream.getAudioTracks().length ? AUDIO_VIDEO_TYPES : VIDEO_TYPES;
  const candidates = supportsType ? types.filter(type => MediaRecorder.isTypeSupported(type)) : [];
  for (const mimeType of [...candidates, '']) {
    try {
      return new MediaRecorder(stream, mimeType ?
        {mimeType, videoBitsPerSecond: 5_000_000} : {videoBitsPerSecond: 5_000_000});
    } catch {}
  }
  throw new Error('No compatible video encoder');
}

export class ViewerCapture {
  constructor({viewport, toolbar, rendererCanvas, overlayCanvas, playingAudio}) {
    this.viewport = viewport;
    this.source = rendererCanvas;
    this.overlay = overlayCanvas;
    this.playingAudio = playingAudio;
    this.lang = document.documentElement.lang.startsWith('zh') ? 'zh' : 'en';
    this.canRecord = typeof MediaRecorder !== 'undefined' && typeof rendererCanvas.captureStream === 'function';
    this.phase = 'idle';
    this.ready = false;
    this.files = new Map();

    this.group = control('div', 'viewer-capture', 'viewer-capture');
    this.group.setAttribute('role', 'group');
    this.screenshot = control('button', 'viewer-screenshot');
    this.record = control('button', 'viewer-record');
    this.imageLink = control('a', 'viewer-image-download');
    this.videoLink = control('a', 'viewer-video-download');
    const audioLabel = control('label', '', 'viewer-capture-audio');
    this.includeAudio = control('input', 'viewer-capture-audio');
    this.includeAudio.type = 'checkbox';
    this.includeAudio.checked = true;
    this.audioText = control('span');
    audioLabel.append(this.includeAudio, this.audioText);
    audioLabel.hidden = !this.canRecord || !playingAudio;
    this.status = control('span', 'viewer-capture-status', 'viewer-capture-status');
    this.status.setAttribute('role', 'status');
    this.status.setAttribute('aria-atomic', 'true');
    this.imageLink.hidden = this.videoLink.hidden = true;
    this.group.append(this.screenshot, this.record, audioLabel, this.imageLink, this.videoLink, this.status);
    toolbar.append(this.group);

    this.indicator = control('div', '', 'viewer-record-indicator');
    this.timer = control('span', '', 'viewer-record-timer');
    this.stop = control('button', 'viewer-record-stop');
    this.indicator.append(this.timer, this.stop);
    this.indicator.hidden = true;
    viewport.append(this.indicator);

    this.screenshot.addEventListener('click', () => {
      if (this.ready && !this.pendingImage) {
        this.pendingImage = true;
        this.updateControls();
      }
    });
    this.record.addEventListener('click', () => {
      if (this.phase === 'idle' && this.ready && this.canRecord) {
        this.phase = 'arming';
        this.updateControls();
      } else {
        this.stopVideo();
      }
    });
    this.stop.addEventListener('click', () => this.stopVideo());
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) this.stopVideo();
    });
    rendererCanvas.addEventListener('webglcontextlost', () => {
      this.contextLost = true;
      this.ready = false;
      this.pendingImage = false;
      this.stopVideo();
      this.updateControls();
    });
    rendererCanvas.addEventListener('webglcontextrestored', () => { this.contextLost = false; });
    window.addEventListener('pagehide', event => {
      if (event.persisted) return;
      this.stopVideo();
      for (const url of this.files.values()) URL.revokeObjectURL(url);
    });
    if (!this.canRecord) this.showStatus('unavailable');
    this.updateControls();
  }

  setLanguage(language) {
    this.lang = language?.startsWith('zh') ? 'zh' : 'en';
    this.updateControls();
    if (this.statusKey) this.showStatus(this.statusKey);
  }

  showStatus(key) {
    this.statusKey = key;
    this.status.textContent = key ? TEXT[this.lang][key] : '';
  }

  updateControls() {
    const text = TEXT[this.lang];
    const active = this.phase === 'arming' || this.phase === 'recording';
    const finishing = this.phase === 'finishing';
    this.group.setAttribute('aria-label', text.group);
    this.screenshot.textContent = text.screenshot;
    this.screenshot.disabled = !this.ready || Boolean(this.pendingImage);
    this.record.textContent = finishing ? text.finishing : active ? text.stop : text.record;
    this.record.setAttribute('aria-pressed', String(active));
    this.record.disabled = !this.canRecord || finishing || (!this.ready && !active);
    this.stop.textContent = text.stop;
    this.audioText.textContent = text.audio;
    this.includeAudio.disabled = this.phase !== 'idle';
    this.imageLink.textContent = text.imageDownload;
    this.videoLink.textContent = text.videoDownload;
    this.indicator.hidden = this.phase !== 'recording';
  }

  save(blob, extension, link) {
    const previous = this.files.get(link);
    if (previous) URL.revokeObjectURL(previous);
    const url = URL.createObjectURL(blob);
    this.files.set(link, url);
    link.href = url;
    link.download = filename(extension);
    link.hidden = false;
    link.click();
  }

  screenshotFrame() {
    const canvas = captureCanvas(this.source, 4096, 2160);
    try {
      composite(canvas, this.source, this.overlay, this.viewport);
      canvas.toBlob(blob => {
        try {
          if (!blob) throw new Error('PNG encoder returned no image');
          this.save(blob, 'png', this.imageLink);
          this.showStatus('imageReady');
        } catch {
          this.showStatus('imageError');
        } finally {
          this.pendingImage = false;
          this.updateControls();
        }
      }, 'image/png');
    } catch {
      this.pendingImage = false;
      this.showStatus('imageError');
      this.updateControls();
    }
  }

  startVideo(timestamp) {
    const canvas = captureCanvas(this.source, 1920, 1080);
    let stream, audio;
    try {
      composite(canvas, this.source, this.overlay, this.viewport);
      stream = canvas.captureStream(FPS);
      if (this.includeAudio.checked) audio = this.playingAudio?.();
      for (const track of audio?.tracks || []) stream.addTrack(track);
      const recorder = recorderFor(stream);
      const recording = {
        canvas, stream, recorder, audio, bytes: 0, chunks: [], started: timestamp,
        lastFrame: timestamp, seconds: -1, limit: false,
      };
      recorder.addEventListener('dataavailable', ({data}) => {
        if (!data.size) return;
        recording.chunks.push(data);
        recording.bytes += data.size;
        if (recording.bytes >= VIDEO_LIMIT && this.recording === recording) {
          recording.limit = true;
          this.stopVideo();
        }
      });
      recorder.addEventListener('stop', () => this.finishVideo(recording), {once: true});
      recorder.addEventListener('error', () => {
        recording.error = true;
        this.stopVideo();
      }, {once: true});
      recorder.start(1000);
      this.recording = recording;
      this.phase = 'recording';
      this.updateTimer(recording, timestamp);
      this.updateControls();
    } catch {
      stream?.getTracks().forEach(track => track.stop());
      audio?.disconnect();
      this.phase = 'idle';
      this.showStatus('videoError');
      this.updateControls();
    }
  }

  stopVideo() {
    if (this.phase === 'arming') {
      this.phase = 'idle';
      this.updateControls();
      return;
    }
    if (this.phase !== 'recording') return;
    this.phase = 'finishing';
    this.updateControls();
    const {recorder} = this.recording;
    if (recorder.state !== 'inactive') recorder.stop();
  }

  finishVideo(recording) {
    recording.stream.getTracks().forEach(track => track.stop());
    recording.audio?.disconnect();
    if (this.recording !== recording) return;
    this.recording = null;
    this.phase = 'idle';
    try {
      if (!recording.bytes || recording.error) throw new Error('No recorded video');
      const type = (recording.recorder.mimeType || recording.chunks[0].type || 'video/webm').split(';')[0];
      const blob = new Blob(recording.chunks, {type});
      this.save(blob, type === 'video/mp4' ? 'mp4' : 'webm', this.videoLink);
      this.showStatus(recording.limit ? 'limit' : 'videoReady');
    } catch {
      this.showStatus('videoError');
    }
    this.updateControls();
  }

  updateTimer(recording, timestamp) {
    const seconds = Math.floor((timestamp - recording.started) / 1000);
    if (seconds === recording.seconds) return;
    const clock = [Math.floor(seconds / 60), seconds % 60].map(n => String(n).padStart(2, '0')).join(':');
    this.timer.textContent = `${TEXT[this.lang].recording} ${clock}`;
    recording.seconds = seconds;
  }

  get needsFrame() {
    return Boolean(this.pendingImage) || this.phase === 'arming' || this.phase === 'recording';
  }

  afterRender(timestamp, rendered) {
    const ready = Boolean(rendered && !this.contextLost && this.source.width && this.source.height);
    if (ready !== this.ready) {
      this.ready = ready;
      this.updateControls();
    }
    if (!ready) return;
    if (this.pendingImage === true) {
      this.pendingImage = 'encoding';
      this.screenshotFrame();
    }
    if (this.phase === 'arming') return this.startVideo(timestamp);
    if (this.phase !== 'recording') return;
    const recording = this.recording;
    this.updateTimer(recording, timestamp);
    if (timestamp - recording.lastFrame >= 1000 / FPS - 2) {
      try {
        composite(recording.canvas, this.source, this.overlay, this.viewport);
        recording.lastFrame = timestamp;
      } catch {
        recording.error = true;
        this.stopVideo();
      }
    }
  }
}
