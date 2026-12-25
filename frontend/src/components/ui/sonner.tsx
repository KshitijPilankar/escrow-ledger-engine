import { Toaster as Sonner, type ToasterProps } from "sonner"
import { useAppliedTheme } from "@/lib/theme"
import { CircleCheckIcon, InfoIcon, TriangleAlertIcon, OctagonXIcon, Loader2Icon } from "lucide-react"

// Tucked under the top bar on the right, so a toast never covers a card footer.
// Follows the workspace theme (lib/theme.ts); marketing pages always get the light toast.
const Toaster = ({ ...props }: ToasterProps) => {
  const theme = useAppliedTheme()
  return (
    <Sonner
      theme={theme}
      position="top-right"
      offset={{ top: 64, right: 24 }}
      mobileOffset={{ top: 64, right: 12, left: 12 }}
      duration={3200}
      className="toaster group !z-[60]"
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
