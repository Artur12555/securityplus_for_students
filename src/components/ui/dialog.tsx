import { Dialog as DialogPrimitive } from '@base-ui/react/dialog'
import { cn } from 'cn'

// A plain popup: closes on a click outside it or on Escape. No visible X (Artur 22.12.2026: "looks ugly"), only a
// close button for screen readers.
function Dialog(props: DialogPrimitive.Root.Props) {
  return <DialogPrimitive.Root data-slot="dialog" {...props} />
}

function DialogContent({ className, children, ...props }: DialogPrimitive.Popup.Props) {
  return (
    <DialogPrimitive.Portal>
      <DialogPrimitive.Backdrop className="fixed inset-0 isolate z-50 bg-black/30 duration-100 supports-backdrop-filter:backdrop-blur-xs data-open:animate-in data-open:fade-in-0 data-closed:animate-out data-closed:fade-out-0" />
      <DialogPrimitive.Popup
        data-slot="dialog-content"
        className={cn(
          'fixed top-1/2 left-1/2 z-50 max-h-[85svh] w-[calc(100%-2rem)] max-w-lg -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-2xl bg-popover p-5 text-popover-foreground shadow-xl ring-1 ring-foreground/10 duration-100 outline-none data-open:animate-in data-open:fade-in-0 data-open:zoom-in-95 data-closed:animate-out data-closed:fade-out-0 data-closed:zoom-out-95 sm:p-6',
          className,
        )}
        {...props}
      >
        {children}
        <DialogPrimitive.Close className="sr-only">Zamknij</DialogPrimitive.Close>
      </DialogPrimitive.Popup>
    </DialogPrimitive.Portal>
  )
}

const DialogTitle = (props: DialogPrimitive.Title.Props) => <DialogPrimitive.Title data-slot="dialog-title" {...props} />
const DialogDescription = (props: DialogPrimitive.Description.Props) => <DialogPrimitive.Description data-slot="dialog-description" {...props} />

export { Dialog, DialogContent, DialogTitle, DialogDescription }
