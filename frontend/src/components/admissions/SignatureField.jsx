import React, { useRef, useState, useEffect } from 'react'

export function SignatureField({ label, value, onChange, required = false, error = '' }) {
  const canvasRef = useRef(null)
  const fileInputRef = useRef(null)
  const [mode, setMode] = useState('draw') // 'draw' | 'upload'
  const [isDrawing, setIsDrawing] = useState(false)

  useEffect(() => {
    if (mode !== 'draw' || !canvasRef.current) return
    const canvas = canvasRef.current
    const ctx = canvas.getContext('2d')
    ctx.lineWidth = 2
    ctx.lineCap = 'round'
    ctx.strokeStyle = '#0f172a'
  }, [mode])

  const getPos = (e) => {
    const canvas = canvasRef.current
    const rect = canvas.getBoundingClientRect()
    const clientX = e.touches ? e.touches[0].clientX : e.clientX
    const clientY = e.touches ? e.touches[0].clientY : e.clientY
    return {
      x: ((clientX - rect.left) * canvas.width) / rect.width,
      y: ((clientY - rect.top) * canvas.height) / rect.height,
    }
  }

  const startDraw = (e) => {
    e.preventDefault()
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    const { x, y } = getPos(e)
    ctx.beginPath()
    ctx.moveTo(x, y)
    setIsDrawing(true)
  }

  const draw = (e) => {
    if (!isDrawing || !canvasRef.current) return
    e.preventDefault()
    const ctx = canvasRef.current.getContext('2d')
    const { x, y } = getPos(e)
    ctx.lineTo(x, y)
    ctx.stroke()
  }

  const stopDraw = () => {
    if (!isDrawing || !canvasRef.current) return
    setIsDrawing(false)
    onChange(canvasRef.current.toDataURL('image/png'))
  }

  const handleClear = () => {
    if (canvasRef.current) {
      const ctx = canvasRef.current.getContext('2d')
      ctx.clearRect(0, 0, canvasRef.current.width, canvasRef.current.height)
    }
    onChange('')
  }

  const handleFileUpload = (e) => {
    const file = e.target.files?.[0]
    if (!file) return
    const reader = new FileReader()
    reader.onload = (ev) => {
      if (ev.target?.result) {
        onChange(String(ev.target.result))
      }
    }
    reader.readAsDataURL(file)
  }

  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-center justify-between gap-2">
        <label className="text-xs font-semibold text-light-on-surface dark:text-dark-on-surface">
          {label} {required && <span className="text-red-500">*</span>}
        </label>
        <div className="flex items-center gap-1 bg-light-surface-container-low dark:bg-dark-surface-container p-0.5 rounded border border-light-outline-variant">
          <button
            type="button"
            onClick={() => setMode('draw')}
            className={`px-2 py-0.5 rounded text-[10px] font-bold cursor-pointer ${
              mode === 'draw' ? 'bg-light-primary text-light-on-primary' : 'text-light-on-surface-variant'
            }`}
          >
            Draw
          </button>
          <button
            type="button"
            onClick={() => setMode('upload')}
            className={`px-2 py-0.5 rounded text-[10px] font-bold cursor-pointer ${
              mode === 'upload' ? 'bg-light-primary text-light-on-primary' : 'text-light-on-surface-variant'
            }`}
          >
            Upload
          </button>
        </div>
      </div>

      {mode === 'draw' ? (
        <div className="border border-light-outline-variant dark:border-dark-outline-variant rounded bg-white p-1.5 flex flex-col gap-1">
          <canvas
            ref={canvasRef}
            width={340}
            height={90}
            onMouseDown={startDraw}
            onMouseMove={draw}
            onMouseUp={stopDraw}
            onMouseLeave={stopDraw}
            onTouchStart={startDraw}
            onTouchMove={draw}
            onTouchEnd={stopDraw}
            className="w-full h-[85px] border border-dashed border-slate-300 rounded cursor-crosshair touch-none bg-slate-50/40"
          />
          <div className="flex items-center justify-between text-[10px] text-light-on-surface-variant">
            <span>{value ? 'Signature captured' : 'Sign inside the box above'}</span>
            <button
              type="button"
              onClick={handleClear}
              className="text-red-600 hover:underline font-semibold cursor-pointer"
            >
              Clear
            </button>
          </div>
        </div>
      ) : (
        <div className="border border-dashed border-light-outline-variant rounded p-3 bg-light-surface-container-low/40 flex flex-col items-center gap-2">
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            onChange={handleFileUpload}
            className="hidden"
          />
          {value ? (
            <div className="flex flex-col items-center gap-1.5">
              <img src={value} alt={label} className="h-14 object-contain bg-white border rounded px-2 py-1" />
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="text-[11px] font-semibold text-light-primary hover:underline cursor-pointer"
                >
                  Change Image
                </button>
                <button
                  type="button"
                  onClick={handleClear}
                  className="text-[11px] font-semibold text-red-600 hover:underline cursor-pointer"
                >
                  Remove
                </button>
              </div>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-light-surface-container-lowest border border-light-outline-variant text-xs font-semibold hover:bg-light-surface-container-low cursor-pointer"
            >
              <span className="material-symbols-outlined text-[15px]">upload</span>
              <span>Upload Signature Image</span>
            </button>
          )}
        </div>
      )}

      {error && <span className="text-[11px] text-red-600 font-medium">{error}</span>}
    </div>
  )
}
