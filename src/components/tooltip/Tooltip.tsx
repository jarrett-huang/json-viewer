import radii from "@/styles/radii.json";
import { styled } from "@mui/material";
import { default as MuiTooltip } from "@mui/material/Tooltip";
import { TooltipProps, tooltipClasses } from "@mui/material/Tooltip";

type AdditionalProps = {
  fontSize?: string;
  backgroundColor?: string;
  fontColor?: string;
  padding?: string;
};

export const Tooltip = styled(
  ({ className, fontSize, ...props }: TooltipProps & AdditionalProps) => (
    <MuiTooltip
      {...props}
      arrow
      placement={props.placement ?? "right"}
      classes={{ popper: className }}
    />
  )
)<AdditionalProps>(
  ({ theme, fontSize, backgroundColor, fontColor, padding }) => ({
    [`& .${tooltipClasses.tooltip}`]: {
      boxShadow: theme.shadows[1],
      borderRadius: radii.compact,
      fontSize: fontSize ?? "13px",
      // 768px = tailwind "md"
      "@media (max-width:767px)": {
        fontSize: fontSize ?? "16px",
      },
      userSelect: "none",
      backgroundColor: backgroundColor,
      color: fontColor,
      padding: padding,
    },
  })
);
