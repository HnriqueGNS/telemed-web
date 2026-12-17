import { useEffect, useRef, useState } from 'react'

export type Escolha = { camera?: string; microfone?: string }

export type Prevista = {
  stream: MediaStream | null
  cameras: MediaDeviceInfo[]
  microfones: MediaDeviceInfo[]
  erro: string
  nivel: number
}

function mensagem(e: unknown) {
  const nome = e instanceof DOMException ? e.name : ''
  if (nome === 'NotAllowedError')
    return 'O navegador bloqueou a câmera e o microfone. Libere o acesso nas configurações do site e recarregue a página.'
  if (nome === 'NotFoundError') return 'Não encontramos câmera ou microfone neste aparelho.'
  if (nome === 'NotReadableError') return 'A câmera ou o microfone estão em uso por outro programa. Feche-o e tente de novo.'
  return 'Não foi possível acessar a câmera e o microfone.'
}

/**
 * Prévia local da câmera e do microfone, com a lista de aparelhos e o nível do som. Nada sai do navegador.
 * Desligada (ativo = false), solta a câmera e o microfone: a chamada abre os seus.
 */
export function usePrevia(ativo: boolean, escolha: Escolha): Prevista {
  const [estado, setEstado] = useState<Prevista>({ stream: null, cameras: [], microfones: [], erro: '', nivel: 0 })
  const quadro = useRef(0)

  useEffect(() => {
    if (!ativo) return
    const midia = navigator.mediaDevices
    if (!midia?.getUserMedia) return
    let cancelado = false
    let stream: MediaStream | null = null
    let audio: AudioContext | null = null
    midia
      .getUserMedia({
        video: escolha.camera ? { deviceId: { exact: escolha.camera } } : true,
        audio: escolha.microfone ? { deviceId: { exact: escolha.microfone } } : true,
      })
      .then(async (s) => {
        if (cancelado) return s.getTracks().forEach((t) => t.stop())
        stream = s
        const aparelhos = await midia.enumerateDevices()
        setEstado({
          stream: s,
          cameras: aparelhos.filter((d) => d.kind === 'videoinput'),
          microfones: aparelhos.filter((d) => d.kind === 'audioinput'),
          erro: '',
          nivel: 0,
        })
        if (typeof AudioContext === 'undefined' || !s.getAudioTracks().length) return
        audio = new AudioContext()
        const analisador = audio.createAnalyser()
        analisador.fftSize = 256
        audio.createMediaStreamSource(s).connect(analisador)
        const dados = new Uint8Array(analisador.frequencyBinCount)
        const medir = () => {
          analisador.getByteFrequencyData(dados)
          const media = dados.reduce((a, b) => a + b, 0) / dados.length
          setEstado((e) => ({ ...e, nivel: Math.min(1, media / 80) }))
          quadro.current = requestAnimationFrame(medir)
        }
        medir()
      })
      .catch((e) => !cancelado && setEstado((s) => ({ ...s, stream: null, erro: mensagem(e) })))
    return () => {
      cancelado = true
      cancelAnimationFrame(quadro.current)
      stream?.getTracks().forEach((t) => t.stop())
      void audio?.close()
      setEstado((e) => ({ ...e, stream: null, nivel: 0 }))
    }
  }, [ativo, escolha.camera, escolha.microfone])

  if (ativo && !navigator.mediaDevices?.getUserMedia)
    return { ...estado, erro: 'Este navegador não dá acesso à câmera e ao microfone. Use uma versão recente do Chrome, Edge, Firefox ou Safari.' }
  return estado
}

/** Re-renderiza de tempos em tempos, para botões que dependem do horário (a sala abre 15 min antes). */
export function useAgora(intervaloMs = 30_000) {
  const [agora, setAgora] = useState(() => Date.now())
  useEffect(() => {
    const t = setInterval(() => setAgora(Date.now()), intervaloMs)
    return () => clearInterval(t)
  }, [intervaloMs])
  return agora
}
