import {
  type AutomaticSpeechRecognitionOutput,
  type AutomaticSpeechRecognitionPipeline,
  env,
  pipeline,
} from '@huggingface/transformers'

const wasmBackend = env.backends.onnx.wasm
if (!wasmBackend) throw new Error('ONNX WASM backend is unavailable')

type Transcriber = AutomaticSpeechRecognitionPipeline
type TranscriberDevice = 'webgpu' | 'wasm'
type TranscriberDtype = 'fp32' | 'q8'
type WebGpuNavigator = Navigator & {
  gpu?: { requestAdapter: () => Promise<unknown> }
}

const SAMPLE_RATE = 16_000
const CHUNK_LENGTH_S = 30
const STRIDE_LENGTH_S = 5

const DTYPE_BY_DEVICE: Record<TranscriberDevice, TranscriberDtype> = {
  webgpu: 'fp32',
  wasm: 'q8',
}

// iOS/iPadOS(모든 브라우저가 WebKit) 및 Safari 판별.
// 워커에서는 maxTouchPoints를 쓸 수 없어 iPadOS(데스크톱 UA)와
// Mac Safari를 구분할 수 없으므로 둘 다 WASM으로 처리한다.
function isAppleWebKit() {
  const ua = self.navigator.userAgent
  if (/iPhone|iPad|iPod/.test(ua)) return true
  return (
    /Macintosh/.test(ua) &&
    /AppleWebKit/.test(ua) &&
    !/Chrome|Chromium|Edg|Firefox/.test(ua)
  )
}

const IS_APPLE_WEBKIT = isAppleWebKit()

if (IS_APPLE_WEBKIT) {
  // 스레드 수만큼 메모리가 늘어나므로 iOS 메모리 한도 대비 단일 스레드
  wasmBackend.numThreads = 1
}

const createTranscriber = pipeline as unknown as (
  task: 'automatic-speech-recognition',
  model: string,
  options: { device: TranscriberDevice; dtype: TranscriberDtype },
) => Promise<Transcriber>

let transcriberPromise: Promise<Transcriber> | undefined

async function isWebGpuAvailable() {
  // iOS Safari의 WebGPU + fp32는 탭 메모리 초과로 크래시를 일으킴
  if (IS_APPLE_WEBKIT) return false
  const { gpu } = self.navigator as WebGpuNavigator
  if (!gpu) return false
  try {
    return (await gpu.requestAdapter()) != null
  } catch {
    return false
  }
}

function loadTranscriber(device: TranscriberDevice) {
  return createTranscriber(
    'automatic-speech-recognition',
    'onnx-community/whisper-tiny.en',
    { device, dtype: DTYPE_BY_DEVICE[device] },
  )
}

async function loadPreferredTranscriber() {
  if (await isWebGpuAvailable()) {
    try {
      return await loadTranscriber('webgpu')
    } catch (error) {
      console.warn('[SpeakTranscription] WebGPU unavailable, using WASM', error)
    }
  }
  return loadTranscriber('wasm')
}

function getTranscriber() {
  transcriberPromise ??= loadPreferredTranscriber().catch((error) => {
    // 실패한 Promise가 캐시되면 이후 모든 요청이 실패하므로 초기화
    transcriberPromise = undefined
    throw error
  })
  return transcriberPromise
}

self.onmessage = async (
  event: MessageEvent<{ id: number; samples?: Float32Array; type?: 'init' }>,
) => {
  const { id, samples, type } = event.data

  if (type === 'init') {
    try {
      await getTranscriber()
    } catch {}
    self.postMessage({ id })
    return
  }

  if (!samples) return

  try {
    const transcriber = await getTranscriber()
    // 30초가 넘는 오디오는 청크로 나눠 메모리 피크를 줄임
    const isLong = samples.length > CHUNK_LENGTH_S * SAMPLE_RATE
    const output = await transcriber(
      samples,
      isLong
        ? { chunk_length_s: CHUNK_LENGTH_S, stride_length_s: STRIDE_LENGTH_S }
        : {},
    )
    const result = Array.isArray(output)
      ? (output[0] as AutomaticSpeechRecognitionOutput | undefined)
      : output
    const text = result?.text
    self.postMessage({ id, text: text?.trim() ?? '' })
  } catch (error) {
    self.postMessage({
      id,
      error: error instanceof Error ? error.message : String(error),
    })
  }
}
