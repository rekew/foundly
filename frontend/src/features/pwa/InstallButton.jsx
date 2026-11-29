import { Download } from 'lucide-react'

import { buttonVariants } from '@/components/ui/button'
import { useInstallPrompt } from './useInstallPrompt'

/** "Install app" button; renders nothing when the browser can't install. */
export function InstallButton({
  className = '',
  variant = 'secondary',
  size = 'sm',
}) {
  const { canInstall, install } = useInstallPrompt()
  if (!canInstall) return null
  return (
    <button
      type="button"
      onClick={install}
      className={`${buttonVariants({ variant, size })} ${className}`}
    >
      <Download className="size-4" aria-hidden /> Install app
    </button>
  )
}
