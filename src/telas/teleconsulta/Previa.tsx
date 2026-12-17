import { useEffect, useRef, useState } from 'react'
import { Aviso, Btn, Icon, Modal, Select } from '../../components/ui'
import { usePrevia, type Escolha } from './dispositivos'

/** Prévia da câmera, escolha de câmera e microfone e o nível do som. */
export function Previa({ ativo, escolha, onEscolha }: { ativo: boolean; escolha: Escolha; onEscolha: (e: Escolha) => void }) {
  const { stream, cameras, microfones, erro, nivel } = usePrevia(ativo, escolha)
  const video = useRef<HTMLVideoElement>(null)
  useEffect(() => {
    if (video.current) video.current.srcObject = stream
  }, [stream])
  const atual = (kind: 'video' | 'audio') =>
    escolha[kind === 'video' ? 'camera' : 'microfone'] ??
    stream
      ?.getTracks()
      .find((t) => t.kind === kind)
      ?.getSettings().deviceId ??
    ''

  return (
    <div>
      <div className="relative mb-4 aspect-video overflow-hidden rounded-2xl bg-slate-900">
        <video ref={video} autoPlay playsInline muted className="h-full w-full -scale-x-100 object-cover" aria-label="Prévia da sua câmera" />
        {!stream && (
          <div className="absolute inset-0 grid place-items-center p-6 text-center text-sm text-slate-300">
            <span>
              <Icon name="camera-video-off" className="mb-2 block text-2xl" />
              {erro ? 'Câmera indisponível' : 'Abrindo a câmera…'}
            </span>
          </div>
        )}
      </div>
      <Aviso>{erro}</Aviso>
      {stream && (
        <div className="grid gap-x-3 sm:grid-cols-2">
          <Select id="prev-cam" label="Câmera" value={atual('video')} onChange={(e) => onEscolha({ ...escolha, camera: e.target.value })}>
            {cameras.map((c, i) => (
              <option key={c.deviceId} value={c.deviceId}>
                {c.label || `Câmera ${i + 1}`}
              </option>
            ))}
          </Select>
          <Select id="prev-mic" label="Microfone" value={atual('audio')} onChange={(e) => onEscolha({ ...escolha, microfone: e.target.value })}>
            {microfones.map((m, i) => (
              <option key={m.deviceId} value={m.deviceId}>
                {m.label || `Microfone ${i + 1}`}
              </option>
            ))}
          </Select>
          <div className="sm:col-span-2">
            <p className="mb-1.5 text-sm font-medium text-slate-800">Fale algo para testar o microfone</p>
            <div
              className="h-2 overflow-hidden rounded-full bg-slate-200"
              role="meter"
              aria-label="Nível do microfone"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={Math.round(nivel * 100)}
            >
              <div className="h-full rounded-full bg-emerald-500 transition-[width] duration-75" style={{ width: `${Math.round(nivel * 100)}%` }} />
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

/** Popup "Testar câmera e microfone": nada é enviado nem gravado. */
export function TestarDispositivos({ onClose }: { onClose: () => void }) {
  const [escolha, setEscolha] = useState<Escolha>({})
  return (
    <Modal open onClose={onClose} title="Testar câmera e microfone" footer={<Btn onClick={onClose}>Pronto</Btn>}>
      <Previa ativo escolha={escolha} onEscolha={setEscolha} />
      <p className="mt-4 text-xs text-slate-600">O teste acontece só no seu aparelho: nada é enviado nem gravado.</p>
    </Modal>
  )
}
