import { Toaster as Sonner, type ToasterProps } from "sonner"
import { useAppliedTheme } from "@/lib/theme"
import { CircleCheckIcon, InfoIcon, TriangleAlertIcon, OctagonXIcon, Loader2Icon } from "lucide-react"

// A compact pill bottom-right, clear of the browser's download popup; the workspace's bottom padding keeps it off footers.
// Follows the workspace theme (lib/theme.ts); marketing pages always get the light toast.
const Toaster = ({ ...props }: ToasterProps) => {
  const theme = useAppliedTheme()
  return (
    <Sonner
      theme={theme}
      position="bottom-right"
      offset={{ bottom: 20, right: 24 }}
      mobileOffset={{ bottom: 20, right: 12, left: 12 }}
      duration={2500}
      closeButton
      className="toaster group !fixed !z-[60]"
      icons={{
        success: <CircleCheckIcon className="size-4" />,
        info: <InfoIcon className="size-4" />,
        warning: <TriangleAlertIcon className="size-4" />,
        error: <OctagonXIcon className="size-4" />,
        loading: <Loader2Icon className="size-4 animate-spin" />,
      }}
      style={
        {
          fontFamily: "inherit",
          "--width": "300px",
          "--normal-bg": "var(--popover)",
          "--normal-text": "var(--popover-foreground)",
          "--normal-border": "var(--border)",
          "--border-radius": "var(--radius)",
        } as React.CSSProperties
      }
      toastOptions={{
        classNames: {
          toast: "cn-toast !shadow-sm",
        },
      }}
      {...props}
    />
  )
}

export { Toaster }
