import type * as React from "react";

type Icons = "x" | "check" | "chevron-down" | "chevron-left" | "chevron-right" | "circle-alert" | "circle-check" | "circle-x" | "clock" | "info" | "triangle-alert" | "plus" | "minus" | "search" | "shopping-bag" | "heart" | "sliders-horizontal" | "loader-circle";

export interface WordmarkProps { size?: "sm" | "md" | "lg"; children?: React.ReactNode }
export declare function Wordmark(props: WordmarkProps): React.ReactElement;
export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> { variant?: "default" | "outline" | "secondary" | "ghost" | "destructive" | "link"; size?: "sm" | "default" | "lg" | "icon" | "icon-sm"; icon?: Icons; iconEnd?: Icons }
export declare function Button(props: ButtonProps): React.ReactElement;
export interface BadgeProps { variant?: "default" | "secondary" | "outline" | "destructive" | "success" | "warning"; icon?: Icons; className?: string; children?: React.ReactNode }
export declare function Badge(props: BadgeProps): React.ReactElement;
export interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> { invalid?: boolean }
export declare function Input(props: InputProps): React.ReactElement;
export interface FieldProps { id: string; label: React.ReactNode; description?: React.ReactNode; error?: React.ReactNode; children: React.ReactElement }
export declare function Field(props: FieldProps): React.ReactElement;
export interface SelectProps extends React.SelectHTMLAttributes<HTMLSelectElement> { options: { value: string; label: string }[]; placeholder?: string; invalid?: boolean }
export declare function Select(props: SelectProps): React.ReactElement;
export interface CheckboxProps { label: React.ReactNode; count?: number; defaultChecked?: boolean; disabled?: boolean }
export declare function Checkbox(props: CheckboxProps): React.ReactElement;
export interface RadioGroupProps { name: string; legend: React.ReactNode; options: { value: string; label: React.ReactNode; meta?: string }[]; defaultValue?: string }
export declare function RadioGroup(props: RadioGroupProps): React.ReactElement;
export interface SwitchProps { id: string; label: React.ReactNode; defaultChecked?: boolean }
export declare function Switch(props: SwitchProps): React.ReactElement;
export interface ChipProps { defaultPressed?: boolean; count?: number; children: React.ReactNode }
export declare function Chip(props: ChipProps): React.ReactElement;
export interface FilterChipProps { name: string; value: string; removeLabel: string }
export declare function FilterChip(props: FilterChipProps): React.ReactElement;
export interface TabsProps { label: string; idPrefix: string; items: { id: string; label: React.ReactNode; content: React.ReactNode }[]; defaultValue?: string }
export declare function Tabs(props: TabsProps): React.ReactElement;
export interface AccordionProps { idPrefix: string; items: { id: string; title: React.ReactNode; content: React.ReactNode }[]; defaultValue?: string }
export declare function Accordion(props: AccordionProps): React.ReactElement;
export interface TooltipProps { label: React.ReactNode; children: React.ReactNode }
export declare function Tooltip(props: TooltipProps): React.ReactElement;
export interface DialogProps { idPrefix: string; title: React.ReactNode; description?: React.ReactNode; closeLabel?: string; footer?: React.ReactNode; children?: React.ReactNode }
export declare function Dialog(props: DialogProps): React.ReactElement;
export interface ToastProps { tone?: "default" | "success" | "warning" | "destructive"; title: React.ReactNode; description?: React.ReactNode; /** A string is drawn as a small outline button. */ action?: React.ReactNode; closeLabel?: string }
export declare function Toast(props: ToastProps): React.ReactElement;
/** Where toasts sit: the page's region at the bottom of the window. */
export interface ToastRegionProps { label: string; className?: string; style?: React.CSSProperties; children?: React.ReactNode }
export declare function ToastRegion(props: ToastRegionProps): React.ReactElement;
export interface SkeletonProps { className?: string; style?: React.CSSProperties }
export declare function Skeleton(props: SkeletonProps): React.ReactElement;
/** One line of unknown text in the surrounding type: `width` in characters (or a CSS length) for the last line, or `index` for the 9, 7, 11, 6, 8 sequence of repeated items. */
export interface SkeletonTextProps { width?: number | string; index?: number; lines?: number }
export declare function SkeletonText(props: SkeletonTextProps): React.ReactElement;
/** The cart count's placeholder: a pill in the count's own box. */
export declare function SkeletonCount(): React.ReactElement;
export interface SpinnerProps { label?: string; size?: number }
export declare function Spinner(props: SpinnerProps): React.ReactElement;
export interface BreadcrumbsProps { label: string; items: { label: React.ReactNode; href?: string }[] }
export declare function Breadcrumbs(props: BreadcrumbsProps): React.ReactElement;
export interface PaginationProps { label: string; pages: (number | "…")[]; current: number; previous: { text: string; label: string }; next: { text: string; label: string } }
export declare function Pagination(props: PaginationProps): React.ReactElement;
/** Strings as Magento formats them; never computed in the storefront. */
export interface PriceProps { price: string; regular?: string; regularLabel?: string; saleLabel?: string; prefix?: string; discount?: string; size?: "sm" | "md" | "lg" | "xl" }
export declare function Price(props: PriceProps): React.ReactElement;
export interface StockBadgeProps { status: "in" | "low" | "out" | "backorder"; label: string }
export declare function StockBadge(props: StockBadgeProps): React.ReactElement;
export interface QuantityStepperProps { label: string; decreaseLabel: string; increaseLabel: string; defaultValue?: number; min?: number; max?: number }
export declare function QuantityStepper(props: QuantityStepperProps): React.ReactElement;
export interface SpecTableProps { caption?: React.ReactNode; rows: { label: React.ReactNode; value: React.ReactNode; figure?: boolean }[] }
export declare function SpecTable(props: SpecTableProps): React.ReactElement;
export interface ProductCardProps { name: string; href?: string; attributes?: string[]; price: PriceProps; stock?: StockBadgeProps; swatches?: { name: string; colour: string }[]; moreSwatches?: string; swatchesLabel?: string; badge?: React.ReactNode; imageCaption?: string }
export declare function ProductCard(props: ProductCardProps): React.ReactElement;
export declare function ProductCardSkeleton(): React.ReactElement;
export interface IconProps { name: Icons; size?: number; className?: string }
export declare function Icon(props: IconProps): React.ReactElement;
/** Preview helper: renders children (or children(scheme)) in a light and a dark pane. */
export interface SchemesProps { stack?: boolean; children: React.ReactNode | ((scheme: "light" | "dark") => React.ReactNode) }
export declare function Schemes(props: SchemesProps): React.ReactElement;

declare global {
  interface Window {
    NorthLoom: { Wordmark: typeof Wordmark; Button: typeof Button; Badge: typeof Badge; Input: typeof Input; Field: typeof Field; Select: typeof Select; Checkbox: typeof Checkbox; RadioGroup: typeof RadioGroup; Switch: typeof Switch; Chip: typeof Chip; FilterChip: typeof FilterChip; Tabs: typeof Tabs; Accordion: typeof Accordion; Tooltip: typeof Tooltip; Dialog: typeof Dialog; Toast: typeof Toast; ToastRegion: typeof ToastRegion; Skeleton: typeof Skeleton; SkeletonText: typeof SkeletonText; SkeletonCount: typeof SkeletonCount; Spinner: typeof Spinner; Breadcrumbs: typeof Breadcrumbs; Pagination: typeof Pagination; Price: typeof Price; StockBadge: typeof StockBadge; QuantityStepper: typeof QuantityStepper; SpecTable: typeof SpecTable; ProductCard: typeof ProductCard; ProductCardSkeleton: typeof ProductCardSkeleton; Icon: typeof Icon; Schemes: typeof Schemes };
  }
}
