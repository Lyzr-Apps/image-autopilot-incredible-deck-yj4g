'use client'

import React, { useState, useRef, useCallback, useEffect } from 'react'
import { callAIAgent, uploadFiles } from '@/lib/aiAgent'
import { Button } from '@/components/ui/button'
import { Slider } from '@/components/ui/slider'
import { Dialog, DialogContent, DialogClose, DialogTitle } from '@/components/ui/dialog'
import { Badge } from '@/components/ui/badge'
import { Switch } from '@/components/ui/switch'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { FiUploadCloud, FiDownload, FiX, FiZoomIn, FiImage, FiLoader, FiCheck, FiAlertCircle, FiTrash2, FiInfo } from 'react-icons/fi'

// ─── Constants ────────────────────────────────────────────────────────────────

const AGENT_ID = '69993a96989b4f2ac3c26b0a'

const ACCEPTED_TYPES = ['image/jpeg', 'image/png', 'image/webp']

const STYLE_PRESETS = [
  'Cinematic',
  'Vibrant Social',
  'Muted Editorial',
  'High Contrast',
  'Warm Vintage',
  'Clean Minimal',
]

const SAMPLE_RESULTS = [
  {
    url: 'https://images.unsplash.com/photo-1506744038136-46273834b3fb?w=600&q=80',
    name: 'landscape-enhanced.jpg',
    editSummary: 'Applied cinematic color grading with enhanced shadows and highlights for dramatic effect.',
    styleApplied: 'Cinematic',
    enhancementDetails: 'Increased dynamic range, applied split-toning with warm highlights and cool shadows, sharpened details in midtones.',
    optimizationNotes: 'Output at 95% JPEG quality, 2400x1600px resolution, sRGB color space.',
  },
  {
    url: 'https://images.unsplash.com/photo-1501785888041-af3ef285b470?w=600&q=80',
    name: 'sunset-valley-enhanced.jpg',
    editSummary: 'Enhanced warm tones and boosted saturation in golden hour hues for a vibrant, inviting look.',
    styleApplied: 'Warm Vintage',
    enhancementDetails: 'Lifted shadows with a warm orange cast, added subtle film grain, reduced clarity slightly for a softer feel.',
    optimizationNotes: 'Output at 90% JPEG quality, 2400x1600px resolution, optimized for web display.',
  },
  {
    url: 'https://images.unsplash.com/photo-1470071459604-3b5ec3a7fe05?w=600&q=80',
    name: 'forest-path-enhanced.jpg',
    editSummary: 'Applied muted editorial tones with desaturated greens and lifted blacks for an editorial magazine look.',
    styleApplied: 'Muted Editorial',
    enhancementDetails: 'Desaturated primary colors by 25%, applied fade effect to blacks, enhanced texture detail in foliage.',
    optimizationNotes: 'Output at 92% JPEG quality, 2400x1600px resolution, Adobe RGB converted to sRGB.',
  },
]

// ─── Types ────────────────────────────────────────────────────────────────────

interface ResultItem {
  url: string
  name: string
  editSummary: string
  styleApplied: string
  enhancementDetails: string
  optimizationNotes: string
}

// ─── Error Boundary ───────────────────────────────────────────────────────────

class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { hasError: boolean; error: string }
> {
  constructor(props: { children: React.ReactNode }) {
    super(props)
    this.state = { hasError: false, error: '' }
  }
  static getDerivedStateFromError(error: Error) {
    return { hasError: true, error: error.message }
  }
  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-background text-foreground">
          <div className="text-center p-8 max-w-md">
            <h2 className="text-xl font-semibold mb-2">Something went wrong</h2>
            <p className="text-muted-foreground mb-4 text-sm">{this.state.error}</p>
            <button
              onClick={() => this.setState({ hasError: false, error: '' })}
              className="px-4 py-2 bg-primary text-primary-foreground rounded-md text-sm"
            >
              Try again
            </button>
          </div>
        </div>
      )
    }
    return this.props.children
  }
}

// ─── Markdown Renderer ───────────────────────────────────────────────────────

function formatInline(text: string) {
  const parts = text.split(/\*\*(.*?)\*\*/g)
  if (parts.length === 1) return text
  return parts.map((part, i) =>
    i % 2 === 1 ? (
      <strong key={i} className="font-semibold">
        {part}
      </strong>
    ) : (
      part
    )
  )
}

function renderMarkdown(text: string) {
  if (!text) return null
  return (
    <div className="space-y-1.5">
      {text.split('\n').map((line, i) => {
        if (line.startsWith('### '))
          return (
            <h4 key={i} className="font-semibold text-sm mt-3 mb-1">
              {line.slice(4)}
            </h4>
          )
        if (line.startsWith('## '))
          return (
            <h3 key={i} className="font-semibold text-base mt-3 mb-1">
              {line.slice(3)}
            </h3>
          )
        if (line.startsWith('# '))
          return (
            <h2 key={i} className="font-bold text-lg mt-4 mb-2">
              {line.slice(2)}
            </h2>
          )
        if (line.startsWith('- ') || line.startsWith('* '))
          return (
            <li key={i} className="ml-4 list-disc text-sm">
              {formatInline(line.slice(2))}
            </li>
          )
        if (/^\d+\.\s/.test(line))
          return (
            <li key={i} className="ml-4 list-decimal text-sm">
              {formatInline(line.replace(/^\d+\.\s/, ''))}
            </li>
          )
        if (!line.trim()) return <div key={i} className="h-1" />
        return (
          <p key={i} className="text-sm">
            {formatInline(line)}
          </p>
        )
      })}
    </div>
  )
}

// ─── Glass Card Component ─────────────────────────────────────────────────────

function GlassCard({
  children,
  className = '',
}: {
  children: React.ReactNode
  className?: string
}) {
  return (
    <div
      className={`backdrop-blur-[16px] bg-white/75 border border-white/[0.18] rounded-[0.875rem] shadow-md ${className}`}
    >
      {children}
    </div>
  )
}

// ─── Upload Zone Component ────────────────────────────────────────────────────

function UploadZone({
  onFilesAdded,
  isEmpty,
}: {
  onFilesAdded: (files: File[]) => void
  isEmpty: boolean
}) {
  const [isDragging, setIsDragging] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)

  const handleDragOver = useCallback((e: React.DragEvent) => {
    e.preventDefault()
    e.stopPropagation()
  }, [])

  const handleDragEnter = useCallback((e: React.DragEvent) => {
    e.preventDefault()
    e.stopPropagation()
    setIsDragging(true)
  }, [])

  const handleDragLeave = useCallback((e: React.DragEvent) => {
    e.preventDefault()
    e.stopPropagation()
    setIsDragging(false)
  }, [])

  const handleDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault()
      e.stopPropagation()
      setIsDragging(false)
      const droppedFiles = Array.from(e.dataTransfer.files).filter((f) =>
        ACCEPTED_TYPES.includes(f.type)
      )
      if (droppedFiles.length > 0) {
        onFilesAdded(droppedFiles)
      }
    },
    [onFilesAdded]
  )

  const handleFileChange = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const selected = e.target.files
      if (selected) {
        const validFiles = Array.from(selected).filter((f) =>
          ACCEPTED_TYPES.includes(f.type)
        )
        if (validFiles.length > 0) {
          onFilesAdded(validFiles)
        }
      }
      if (inputRef.current) {
        inputRef.current.value = ''
      }
    },
    [onFilesAdded]
  )

  return (
    <div
      onDragOver={handleDragOver}
      onDragEnter={handleDragEnter}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
      onClick={() => inputRef.current?.click()}
      className={`relative cursor-pointer rounded-[0.875rem] border-2 border-dashed transition-all duration-300 ${isDragging ? 'border-primary bg-primary/5 scale-[1.01]' : 'border-border hover:border-primary/50 hover:bg-muted/30'} ${isEmpty ? 'py-16' : 'py-8'}`}
    >
      <input
        ref={inputRef}
        type="file"
        multiple
        accept="image/jpeg,image/png,image/webp"
        onChange={handleFileChange}
        className="hidden"
      />
      <div className="flex flex-col items-center justify-center gap-3 text-center px-4">
        <div className="w-14 h-14 rounded-full bg-primary/10 flex items-center justify-center">
          <FiUploadCloud className="w-7 h-7 text-primary" />
        </div>
        <div>
          <p className="text-sm font-medium text-foreground">
            Drop images here or click to browse
          </p>
          <p className="text-xs text-muted-foreground mt-1">
            JPG, PNG, WEBP supported
          </p>
        </div>
      </div>
    </div>
  )
}

// ─── Thumbnail Strip Component ────────────────────────────────────────────────

function ThumbnailStrip({
  files,
  previewUrls,
  onRemove,
  onClearAll,
}: {
  files: File[]
  previewUrls: string[]
  onRemove: (index: number) => void
  onClearAll: () => void
}) {
  if (files.length === 0) return null

  return (
    <div className="mt-4">
      <div className="flex items-center justify-between mb-2">
        <p className="text-xs font-medium text-muted-foreground">
          {files.length} image{files.length !== 1 ? 's' : ''} selected
        </p>
        <button
          onClick={onClearAll}
          className="text-xs text-muted-foreground hover:text-destructive transition-colors font-medium flex items-center gap-1"
        >
          <FiTrash2 className="w-3 h-3" />
          Clear All
        </button>
      </div>
      <div className="flex gap-3 overflow-x-auto pb-2">
        {files.map((file, idx) => (
          <div
            key={`${file.name}-${idx}`}
            className="relative flex-shrink-0 group"
          >
            <div className="w-20 h-20 rounded-lg overflow-hidden border border-border bg-muted">
              {previewUrls[idx] ? (
                <img
                  src={previewUrls[idx]}
                  alt={file.name}
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="w-full h-full flex items-center justify-center">
                  <FiImage className="w-6 h-6 text-muted-foreground" />
                </div>
              )}
            </div>
            <button
              onClick={(e) => {
                e.stopPropagation()
                onRemove(idx)
              }}
              className="absolute -top-2 -right-2 w-5 h-5 rounded-full bg-destructive text-destructive-foreground flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity shadow-sm"
            >
              <FiX className="w-3 h-3" />
            </button>
            <p className="text-[10px] text-muted-foreground mt-1 truncate w-20 text-center">
              {file.name}
            </p>
          </div>
        ))}
      </div>
    </div>
  )
}

// ─── Style Preset Chips ───────────────────────────────────────────────────────

function StyleChips({
  selected,
  onSelect,
}: {
  selected: string | null
  onSelect: (preset: string | null) => void
}) {
  return (
    <div className="flex flex-wrap gap-2">
      {STYLE_PRESETS.map((preset) => {
        const isSelected = selected === preset
        return (
          <button
            key={preset}
            onClick={() => onSelect(isSelected ? null : preset)}
            className={`px-3.5 py-1.5 rounded-full text-xs font-medium transition-all duration-200 border ${isSelected ? 'bg-primary text-primary-foreground border-primary shadow-sm' : 'bg-white/60 text-foreground border-border hover:border-primary/40 hover:bg-primary/5'}`}
          >
            {preset}
          </button>
        )
      })}
    </div>
  )
}

// ─── Result Card Component ────────────────────────────────────────────────────

function ResultCard({
  result,
  onPreview,
  onDownload,
}: {
  result: ResultItem
  onPreview: () => void
  onDownload: () => void
}) {
  const [imageLoaded, setImageLoaded] = useState(false)

  return (
    <GlassCard className="overflow-hidden group">
      <div className="relative aspect-[4/3] bg-muted overflow-hidden">
        {!imageLoaded && (
          <div className="absolute inset-0 flex items-center justify-center">
            <div className="animate-pulse bg-muted rounded w-full h-full" />
          </div>
        )}
        <img
          src={result.url}
          alt={result.name}
          className={`w-full h-full object-cover transition-transform duration-500 group-hover:scale-105 ${imageLoaded ? 'opacity-100' : 'opacity-0'}`}
          onLoad={() => setImageLoaded(true)}
        />
        <div className="absolute inset-0 bg-black/0 group-hover:bg-black/40 transition-all duration-300 flex items-center justify-center gap-3 opacity-0 group-hover:opacity-100">
          <button
            onClick={onPreview}
            className="w-10 h-10 rounded-full bg-white/90 flex items-center justify-center text-foreground hover:bg-white transition-colors shadow-lg"
            aria-label="Preview image"
          >
            <FiZoomIn className="w-5 h-5" />
          </button>
          <button
            onClick={onDownload}
            className="w-10 h-10 rounded-full bg-white/90 flex items-center justify-center text-foreground hover:bg-white transition-colors shadow-lg"
            aria-label="Download image"
          >
            <FiDownload className="w-5 h-5" />
          </button>
        </div>
      </div>
      <div className="p-4 space-y-2">
        <div className="flex items-center justify-between">
          <p className="text-sm font-medium text-foreground truncate flex-1 mr-2">
            {result.name}
          </p>
          {result.styleApplied && (
            <Badge variant="secondary" className="text-[10px] flex-shrink-0">
              {result.styleApplied}
            </Badge>
          )}
        </div>
        {result.editSummary && (
          <div className="text-xs text-muted-foreground leading-relaxed">
            {renderMarkdown(result.editSummary)}
          </div>
        )}
        {result.enhancementDetails && (
          <details className="text-xs">
            <summary className="cursor-pointer text-muted-foreground hover:text-foreground transition-colors font-medium flex items-center gap-1">
              <FiInfo className="w-3 h-3" />
              Enhancement Details
            </summary>
            <div className="mt-1.5 text-muted-foreground leading-relaxed pl-4 border-l-2 border-border">
              {renderMarkdown(result.enhancementDetails)}
            </div>
          </details>
        )}
        {result.optimizationNotes && (
          <p className="text-[11px] text-muted-foreground/70 italic">
            {result.optimizationNotes}
          </p>
        )}
      </div>
    </GlassCard>
  )
}

// ─── Agent Status Component ───────────────────────────────────────────────────

function AgentStatus({ isActive }: { isActive: boolean }) {
  return (
    <GlassCard className="p-4">
      <div className="flex items-center gap-3">
        <div
          className={`w-2.5 h-2.5 rounded-full flex-shrink-0 ${isActive ? 'bg-primary animate-pulse' : 'bg-green-500'}`}
        />
        <div className="flex-1 min-w-0">
          <p className="text-sm font-medium text-foreground">Image Editor Agent</p>
          <p className="text-xs text-muted-foreground truncate">
            Interprets editing instructions, applies filters and enhancements, outputs optimized visuals
          </p>
        </div>
        <Badge
          variant={isActive ? 'default' : 'secondary'}
          className="text-[10px] flex-shrink-0"
        >
          {isActive ? 'Processing' : 'Ready'}
        </Badge>
      </div>
    </GlassCard>
  )
}

// ─── Main Page Component ──────────────────────────────────────────────────────

export default function Page() {
  // State
  const [uploadedFiles, setUploadedFiles] = useState<File[]>([])
  const [previewUrls, setPreviewUrls] = useState<string[]>([])
  const [instructions, setInstructions] = useState('')
  const [selectedPreset, setSelectedPreset] = useState<string | null>(null)
  const [intensity, setIntensity] = useState([5])
  const [isProcessing, setIsProcessing] = useState(false)
  const [results, setResults] = useState<ResultItem[]>([])
  const [error, setError] = useState<string | null>(null)
  const [previewImage, setPreviewImage] = useState<string | null>(null)
  const [showSampleData, setShowSampleData] = useState(false)
  const [statusMessage, setStatusMessage] = useState<string | null>(null)

  // Computed
  const displayResults = showSampleData && results.length === 0 ? SAMPLE_RESULTS : results
  const hasFiles = uploadedFiles.length > 0

  // Clean up preview URLs on unmount
  useEffect(() => {
    return () => {
      previewUrls.forEach((url) => URL.revokeObjectURL(url))
    }
  }, [])

  // File handlers
  const handleFilesAdded = useCallback(
    (newFiles: File[]) => {
      const updatedFiles = [...uploadedFiles, ...newFiles]
      const newUrls = newFiles.map((f) => URL.createObjectURL(f))
      const updatedUrls = [...previewUrls, ...newUrls]
      setUploadedFiles(updatedFiles)
      setPreviewUrls(updatedUrls)
      setError(null)
    },
    [uploadedFiles, previewUrls]
  )

  const handleRemoveFile = useCallback(
    (index: number) => {
      const url = previewUrls[index]
      if (url) URL.revokeObjectURL(url)
      setUploadedFiles((prev) => prev.filter((_, i) => i !== index))
      setPreviewUrls((prev) => prev.filter((_, i) => i !== index))
    },
    [previewUrls]
  )

  const handleClearAll = useCallback(() => {
    previewUrls.forEach((url) => URL.revokeObjectURL(url))
    setUploadedFiles([])
    setPreviewUrls([])
  }, [previewUrls])

  // Enhance handler
  const handleEnhance = async () => {
    setIsProcessing(true)
    setError(null)
    setResults([])
    setStatusMessage('Uploading images...')

    try {
      // Step 1: Upload files
      const uploadResult = await uploadFiles(uploadedFiles)
      if (!uploadResult.success) {
        setError('Failed to upload images. Please try again.')
        setIsProcessing(false)
        setStatusMessage(null)
        return
      }

      setStatusMessage('Enhancing images with AI...')

      // Step 2: Build the message
      let message = ''
      if (selectedPreset) {
        message += `Apply the "${selectedPreset}" preset style. `
      }
      if (instructions.trim()) {
        message += instructions.trim() + ' '
      }
      if (!selectedPreset && !instructions.trim()) {
        message += 'Enhance and optimize these images for professional use. '
      }
      message += `Intensity level: ${intensity[0]}/10.`

      // Step 3: Call agent
      const result = await callAIAgent(message, AGENT_ID, {
        assets: uploadResult.asset_ids,
      })

      // Step 4: Parse response
      if (result.success) {
        const responseData = result?.response?.result || {}
        const artifactFiles = result?.module_outputs?.artifact_files

        if (Array.isArray(artifactFiles) && artifactFiles.length > 0) {
          const newResults: ResultItem[] = artifactFiles.map((file) => ({
            url: file?.file_url ?? '',
            name: file?.name ?? 'enhanced-image',
            editSummary: responseData?.edit_summary ?? '',
            styleApplied: responseData?.style_applied ?? '',
            enhancementDetails: responseData?.enhancement_details ?? '',
            optimizationNotes: responseData?.optimization_notes ?? '',
          }))
          setResults(newResults)
          setStatusMessage('Enhancement complete!')
          setTimeout(() => setStatusMessage(null), 3000)
        } else {
          setError('No enhanced images were returned. Try adjusting your instructions.')
          setStatusMessage(null)
        }
      } else {
        setError(
          result?.error ||
            'Enhancement failed - try adjusting instructions and reprocessing.'
        )
        setStatusMessage(null)
      }
    } catch (err) {
      setError('Enhancement failed - try adjusting instructions and reprocessing.')
      setStatusMessage(null)
    } finally {
      setIsProcessing(false)
    }
  }

  // Download handlers
  const handleDownload = async (url: string, filename: string) => {
    try {
      const response = await fetch(url)
      const blob = await response.blob()
      const blobUrl = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = blobUrl
      a.download = filename
      document.body.appendChild(a)
      a.click()
      document.body.removeChild(a)
      URL.revokeObjectURL(blobUrl)
    } catch {
      // Silent fail for download
    }
  }

  const handleDownloadAll = () => {
    displayResults.forEach((r) => handleDownload(r.url, r.name))
  }

  return (
    <ErrorBoundary>
      <div
        className="min-h-screen font-sans"
        style={{
          background:
            'linear-gradient(135deg, hsl(30, 50%, 97%) 0%, hsl(20, 45%, 95%) 35%, hsl(40, 40%, 96%) 70%, hsl(15, 35%, 97%) 100%)',
          letterSpacing: '-0.01em',
          lineHeight: '1.55',
        }}
      >
        {/* ── Header ───────────────────────────────────────────────────── */}
        <header className="sticky top-0 z-40 backdrop-blur-[16px] bg-white/75 border-b border-white/[0.18] shadow-sm">
          <div className="max-w-5xl mx-auto px-4 sm:px-6 py-4 flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-primary/10 flex items-center justify-center">
                <FiImage className="w-5 h-5 text-primary" />
              </div>
              <div>
                <h1 className="text-lg font-semibold text-foreground tracking-tight">
                  ImageFlow Studio
                </h1>
                <p className="text-[11px] text-muted-foreground -mt-0.5">
                  AI-Powered Image Enhancement
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <Label
                htmlFor="sample-toggle"
                className="text-xs text-muted-foreground cursor-pointer"
              >
                Sample Data
              </Label>
              <Switch
                id="sample-toggle"
                checked={showSampleData}
                onCheckedChange={setShowSampleData}
              />
            </div>
          </div>
        </header>

        {/* ── Main Content ─────────────────────────────────────────────── */}
        <main className="max-w-5xl mx-auto px-4 sm:px-6 py-8 space-y-8">
          {/* ── Status Message ──────────────────────────────────────────── */}
          {statusMessage && (
            <div className="flex items-center gap-2 px-4 py-2.5 rounded-[0.875rem] bg-primary/10 border border-primary/20 text-sm text-foreground">
              {isProcessing ? (
                <FiLoader className="w-4 h-4 text-primary animate-spin flex-shrink-0" />
              ) : (
                <FiCheck className="w-4 h-4 text-primary flex-shrink-0" />
              )}
              {statusMessage}
            </div>
          )}

          {/* ── Error Message ──────────────────────────────────────────── */}
          {error && (
            <div className="flex items-start gap-2 px-4 py-3 rounded-[0.875rem] bg-destructive/10 border border-destructive/20 text-sm text-destructive">
              <FiAlertCircle className="w-4 h-4 mt-0.5 flex-shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {/* ── Section 1: Upload Zone ─────────────────────────────────── */}
          <GlassCard className="p-6">
            <h2 className="text-sm font-semibold text-foreground mb-4 flex items-center gap-2">
              <FiUploadCloud className="w-4 h-4 text-primary" />
              Upload Images
            </h2>
            <UploadZone
              onFilesAdded={handleFilesAdded}
              isEmpty={!hasFiles}
            />
            <ThumbnailStrip
              files={uploadedFiles}
              previewUrls={previewUrls}
              onRemove={handleRemoveFile}
              onClearAll={handleClearAll}
            />
            {!hasFiles && !showSampleData && (
              <p className="text-center text-xs text-muted-foreground mt-3">
                Upload images to get started
              </p>
            )}
          </GlassCard>

          {/* ── Section 2: Editing Controls ────────────────────────────── */}
          <GlassCard className="p-6">
            <h2 className="text-sm font-semibold text-foreground mb-4 flex items-center gap-2">
              <FiImage className="w-4 h-4 text-primary" />
              Editing Controls
            </h2>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {/* Left Column: Instructions */}
              <div className="space-y-2">
                <Label
                  htmlFor="instructions"
                  className="text-xs font-medium text-muted-foreground"
                >
                  Instructions
                </Label>
                <Textarea
                  id="instructions"
                  placeholder="Describe your edits... e.g. 'Make the colors more vibrant, increase contrast, and add a warm tone'"
                  value={showSampleData && !instructions ? 'Enhance the colors and add cinematic lighting with subtle warm tones' : instructions}
                  onChange={(e) => setInstructions(e.target.value)}
                  rows={4}
                  className="resize-none bg-white/50 border-border focus:border-primary text-sm"
                />
              </div>

              {/* Right Column: Style Presets */}
              <div className="space-y-2">
                <Label className="text-xs font-medium text-muted-foreground">
                  Style Presets
                </Label>
                <StyleChips
                  selected={showSampleData && !selectedPreset ? 'Cinematic' : selectedPreset}
                  onSelect={setSelectedPreset}
                />
                <p className="text-[11px] text-muted-foreground mt-2">
                  Select a preset to apply a predefined look, or leave blank for custom editing
                </p>
              </div>
            </div>

            {/* Intensity Slider */}
            <div className="mt-6 space-y-3">
              <div className="flex items-center justify-between">
                <Label className="text-xs font-medium text-muted-foreground">
                  Intensity
                </Label>
                <span className="text-xs font-medium text-primary">
                  {intensity[0]}/10
                </span>
              </div>
              <div className="flex items-center gap-4">
                <span className="text-[11px] text-muted-foreground flex-shrink-0 w-10">
                  Subtle
                </span>
                <Slider
                  value={intensity}
                  onValueChange={setIntensity}
                  min={1}
                  max={10}
                  step={1}
                  className="flex-1"
                />
                <span className="text-[11px] text-muted-foreground flex-shrink-0 w-10 text-right">
                  Strong
                </span>
              </div>
            </div>
          </GlassCard>

          {/* ── Section 3: Enhance CTA ─────────────────────────────────── */}
          <Button
            onClick={handleEnhance}
            disabled={!hasFiles || isProcessing}
            className="w-full h-12 text-sm font-semibold rounded-[0.875rem] shadow-md transition-all duration-300 hover:shadow-lg hover:scale-[1.01] disabled:opacity-50 disabled:cursor-not-allowed"
            size="lg"
          >
            {isProcessing ? (
              <>
                <FiLoader className="w-4 h-4 mr-2 animate-spin" />
                Enhancing Images...
              </>
            ) : (
              <>
                <FiImage className="w-4 h-4 mr-2" />
                Enhance Images
              </>
            )}
          </Button>

          {/* ── Section 4: Results Gallery ──────────────────────────────── */}
          {displayResults.length > 0 && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-semibold text-foreground">
                  Results
                </h2>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={handleDownloadAll}
                  className="text-xs rounded-[0.875rem] bg-white/60 border-border hover:border-primary/40"
                >
                  <FiDownload className="w-3.5 h-3.5 mr-1.5" />
                  Download All
                </Button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
                {displayResults.map((result, idx) => (
                  <ResultCard
                    key={`${result.name}-${idx}`}
                    result={result}
                    onPreview={() => setPreviewImage(result.url)}
                    onDownload={() => handleDownload(result.url, result.name)}
                  />
                ))}
              </div>
            </div>
          )}

          {/* ── Agent Status ───────────────────────────────────────────── */}
          <AgentStatus isActive={isProcessing} />
        </main>

        {/* ── Section 5: Preview Modal ─────────────────────────────────── */}
        <Dialog
          open={previewImage !== null}
          onOpenChange={(open) => {
            if (!open) setPreviewImage(null)
          }}
        >
          <DialogContent className="max-w-4xl w-full p-0 overflow-hidden rounded-[0.875rem] bg-black/90 border-none">
            <DialogTitle className="sr-only">Image Preview</DialogTitle>
            <div className="relative">
              <DialogClose className="absolute top-3 right-3 z-10 w-9 h-9 rounded-full bg-white/20 hover:bg-white/30 flex items-center justify-center text-white transition-colors backdrop-blur-sm">
                <FiX className="w-5 h-5" />
              </DialogClose>
              {previewImage && (
                <div className="flex flex-col items-center">
                  <img
                    src={previewImage}
                    alt="Preview"
                    className="max-h-[80vh] w-auto object-contain"
                  />
                  <div className="p-4 w-full flex justify-center">
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => {
                        const matchingResult = displayResults.find(
                          (r) => r.url === previewImage
                        )
                        handleDownload(
                          previewImage,
                          matchingResult?.name ?? 'download'
                        )
                      }}
                      className="rounded-[0.875rem] bg-white/20 hover:bg-white/30 text-white border-none"
                    >
                      <FiDownload className="w-4 h-4 mr-2" />
                      Download
                    </Button>
                  </div>
                </div>
              )}
            </div>
          </DialogContent>
        </Dialog>
      </div>
    </ErrorBoundary>
  )
}
