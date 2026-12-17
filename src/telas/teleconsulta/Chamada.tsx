import { DisconnectReason, Room, RoomEvent, Track, type RemoteTrack } from 'livekit-client'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { urlDoVideo } from '../../api/teleconsulta'
import { Aviso, Icon } from '../../components/ui'
import type { Escolha } from './dispositivos'

export type FimDaChamada = 'encerrada' | 'saiu' | 'falha'

/**
 * Chamada de vídeo (LiveKit) entre o médico e o paciente. Nada é gravado. A sala é apagada quando o médico
 * encerra: aí a chamada termina para os dois (fim = 'encerrada').
 */
export function Chamada({
  token,
  escolha,
  nomeDoOutro,
  onFim,
  acoes,
}: {
  token: string
  escolha: Escolha
  nomeDoOutro: string
  onFim: (fim: FimDaChamada) => void
  acoes?: ReactNode
}) {
  const remoto = useRef<HTMLVideoElement>(null)
  const local = useRef<HTMLVideoElement>(null)
  const sons = useRef<HTMLDivElement>(null)
  const sala = useRef<Room | null>(null)
  const fim = useRef(onFim)
  useEffect(() => {
    fim.current = onFim
  }, [onFim])
  const [conectado, setConectado] = useState(false)
  const [outroPresente, setOutroPresente] = useState(false)
  const [videoDoOutro, setVideoDoOutro] = useState(false)
  const [microfone, setMicrofone] = useState(true)
  const [camera, setCamera] = useState(true)
  const [erro, setErro] = useState('')

  useEffect(() => {
    const room = new Room({ adaptiveStream: true, dynacast: true })
    sala.current = room
    let saindo = false
    const anexar = (track: RemoteTrack) => {
      if (track.kind === Track.Kind.Video && remoto.current) {
        track.attach(remoto.current)
        setVideoDoOutro(true)
      } else if (track.kind === Track.Kind.Audio && sons.current) {
        sons.current.appendChild(track.attach())
      }
    }
    room
      .on(RoomEvent.TrackSubscribed, (track) => anexar(track))
      .on(RoomEvent.TrackUnsubscribed, (track) => {
        track.detach().forEach((el) => el !== remoto.current && el.remove())
        if (track.kind === Track.Kind.Video) setVideoDoOutro(false)
      })
      .on(RoomEvent.ParticipantConnected, () => setOutroPresente(true))
      .on(RoomEvent.ParticipantDisconnected, () => {
        setOutroPresente(false)
        setVideoDoOutro(false)
      })
      .on(RoomEvent.LocalTrackPublished, (pub) => {
        if (pub.track?.kind === Track.Kind.Video && local.current) pub.track.attach(local.current)
      })
      .on(RoomEvent.Disconnected, (motivo) => {
        if (saindo) return
        fim.current(motivo === DisconnectReason.ROOM_DELETED ? 'encerrada' : motivo === DisconnectReason.CLIENT_INITIATED ? 'saiu' : 'falha')
      })

    room
      .connect(urlDoVideo(), token)
      .then(async () => {
        if (saindo) return
        setConectado(true)
        setOutroPresente(room.remoteParticipants.size > 0)
        room.remoteParticipants.forEach((p) => p.trackPublications.forEach((pub) => pub.track && anexar(pub.track as RemoteTrack)))
        try {
          await room.localParticipant.setMicrophoneEnabled(true, escolha.microfone ? { deviceId: escolha.microfone } : undefined)
          await room.localParticipant.setCameraEnabled(true, escolha.camera ? { deviceId: escolha.camera } : undefined)
        } catch {
          setErro('Não foi possível ligar a câmera ou o microfone. Confira a permissão do navegador.')
        }
        // Os botões mostram o que de fato ligou (sem permissão, a câmera fica desligada e o quadro some).
        setMicrofone(room.localParticipant.isMicrophoneEnabled)
        setCamera(room.localParticipant.isCameraEnabled)
      })
      .catch(() => {
        if (!saindo) fim.current('falha')
      })

    return () => {
      saindo = true
      void room.disconnect()
      sala.current = null
    }
    // O token e os aparelhos escolhidos valem para esta conexão; trocar o token cria outra.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token])

  async function alternarMicrofone() {
    const ligado = !microfone
    await sala.current?.localParticipant.setMicrophoneEnabled(ligado)
    setMicrofone(ligado)
  }
  async function alternarCamera() {
    const ligada = !camera
    await sala.current?.localParticipant.setCameraEnabled(ligada)
    setCamera(ligada)
  }

  const BOTAO =
    'grid h-12 w-12 place-items-center rounded-full text-lg focus:outline-none focus-visible:ring-4 focus-visible:ring-teal-300 disabled:opacity-50'

  return (
    <div>
      <Aviso>{erro}</Aviso>
      <div className="relative aspect-video overflow-hidden rounded-2xl bg-slate-900 text-white">
        <video ref={remoto} autoPlay playsInline className="h-full w-full object-cover" aria-label={`Vídeo de ${nomeDoOutro}`} />
        {!videoDoOutro && (
          <div className="absolute inset-0 grid place-items-center p-6 text-center text-sm text-slate-300" role="status">
            {!conectado
              ? 'Conectando…'
              : outroPresente
                ? `${nomeDoOutro} está com a câmera desligada`
                : `Aguardando ${nomeDoOutro} entrar na chamada…`}
          </div>
        )}
        <video
          ref={local}
          autoPlay
          playsInline
          muted
          className={`absolute bottom-3 right-3 aspect-video w-1/4 min-w-28 -scale-x-100 rounded-xl object-cover ring-2 ring-white/40 ${camera ? '' : 'invisible'}`}
          aria-label="Seu vídeo"
        />
      </div>
      <div ref={sons} className="hidden" />
      <div className="mt-4 flex flex-wrap items-center justify-center gap-3">
        <button
          type="button"
          onClick={() => void alternarMicrofone()}
          disabled={!conectado}
          aria-pressed={!microfone}
          className={`${BOTAO} ${microfone ? 'bg-slate-200 text-slate-800 hover:bg-slate-300' : 'bg-rose-600 text-white hover:bg-rose-700'}`}
          aria-label={microfone ? 'Desligar microfone' : 'Ligar microfone'}
          title={microfone ? 'Desligar microfone' : 'Ligar microfone'}
        >
          <Icon name={microfone ? 'mic' : 'mic-mute'} />
        </button>
        <button
          type="button"
          onClick={() => void alternarCamera()}
          disabled={!conectado}
          aria-pressed={!camera}
          className={`${BOTAO} ${camera ? 'bg-slate-200 text-slate-800 hover:bg-slate-300' : 'bg-rose-600 text-white hover:bg-rose-700'}`}
          aria-label={camera ? 'Desligar câmera' : 'Ligar câmera'}
          title={camera ? 'Desligar câmera' : 'Ligar câmera'}
        >
          <Icon name={camera ? 'camera-video' : 'camera-video-off'} />
        </button>
        {acoes}
      </div>
    </div>
  )
}
