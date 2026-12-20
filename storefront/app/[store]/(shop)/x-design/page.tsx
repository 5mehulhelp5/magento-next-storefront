import { PlusIcon, XIcon } from "lucide-react";
import type { ReactNode } from "react";

import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { Badge } from "@/components/ui/badge";
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@/components/ui/breadcrumb";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerHeader,
  DrawerTitle,
  DrawerTrigger,
} from "@/components/ui/drawer";
import {
  Field,
  FieldDescription,
  FieldError,
  FieldLabel,
  FieldLegend,
  FieldSet,
} from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Pagination,
  PaginationContent,
  PaginationEllipsis,
  PaginationItem,
  PaginationLink,
  PaginationNext,
  PaginationPrevious,
} from "@/components/ui/pagination";
import { Popover, PopoverContent, PopoverTitle, PopoverTrigger } from "@/components/ui/popover";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { Textarea } from "@/components/ui/textarea";
import {
  NumberField,
  NumberFieldDecrement,
  NumberFieldGroup,
  NumberFieldIncrement,
  NumberFieldInput,
} from "@/components/ui/number-field";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { LoadingRegion } from "@/components/ui/loading-region";
import { Placeholder } from "@/components/ui/placeholder";
import { Skeleton } from "@/components/ui/skeleton";
import { Spinner } from "@/components/ui/spinner";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { textLinkVariants } from "@/components/ui/text-link-variants";
import { Toggle } from "@/components/ui/toggle";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { MegaMenu } from "@/components/header/mega-menu";
import { formatMoney } from "@/lib/format/money";

import { specimen } from "./specimen";
import type { SpecimenText } from "./specimen";
import { ToastDemo } from "./toast-demo";

// The design-system preview: every primitive in both colour schemes, with short and long text.
// The proxy serves it at /design-preview only with DESIGN_PREVIEW=1 on a local deployment.

const { ui } = specimen;
const PRICE_FORMAT = { locale: "en-US", currency: "USD" };

function Row({ name, children }: { name: string; children: ReactNode }) {
  return (
    <section className="grid gap-2 border-t py-4 md:grid-cols-[10rem_1fr]">
      <h2 className="figure-xs text-muted-foreground">{name}</h2>
      <div className="flex min-w-0 flex-wrap items-start gap-3">{children}</div>
    </section>
  );
}

function Specimens({ text, id }: { text: SpecimenText; id: string }) {
  return (
    <div className="flex min-w-0 flex-col">
      <Row name="Type">
        <div className="flex min-w-0 flex-col gap-2">
          <p className="heading text-3xl">{text.title}</p>
          <p className="heading text-xl">{text.accordion}</p>
          <p className="text-base">{text.body}</p>
          <p className="text-sm text-muted-foreground">{text.help}</p>
          <p className="figure-xl">{formatMoney(129, PRICE_FORMAT)}</p>
          <p className="figure-sm text-muted-foreground">{specimen.sku}</p>
        </div>
      </Row>
      <Row name="Button">
        <Button>{text.action}</Button>
        <Button variant="outline">{text.secondary}</Button>
        <Button variant="secondary">{text.secondary}</Button>
        <Button variant="ghost">{text.ghost}</Button>
        <Button variant="destructive">{text.danger}</Button>
        <Button variant="link">{text.ghost}</Button>
        <Button variant="current">{text.secondary}</Button>
        <Button variant="filter" size="sm">
          {text.chip}
          <XIcon className="size-3.5" />
        </Button>
        <Button disabled aria-busy>
          <Spinner data-icon="inline-start" />
          {text.action}
        </Button>
        <Button size="sm">{text.secondary}</Button>
        <Button size="lg">{text.action}</Button>
      </Row>
      <Row name="Text link">
        <p className="m-0 max-w-120">
          {text.body}{" "}
          <a href="#text-link" className={textLinkVariants()}>
            {text.ghost}
          </a>
        </p>
        <a href="#text-link" className={textLinkVariants({ size: "sm" })}>
          {text.secondary}
        </a>
        <button type="button" className={textLinkVariants({ size: "sm" })}>
          {text.ghost}
        </button>
        <button type="button" disabled className={textLinkVariants({ size: "sm" })}>
          {text.ghost}
        </button>
      </Row>
      <Row name="Icon button · Tooltip">
        <Tooltip>
          <TooltipTrigger render={<Button variant="outline" size="icon" aria-label={ui.tooltip} />}>
            <PlusIcon />
          </TooltipTrigger>
          <TooltipContent>{ui.tooltip}</TooltipContent>
        </Tooltip>
        <Button variant="ghost" size="icon-lg" aria-label={ui.tooltip}>
          <PlusIcon />
        </Button>
        <Button variant="ghost" size="icon" aria-label={ui.tooltip}>
          <PlusIcon />
        </Button>
        <Button variant="outline" size="icon-sm" aria-label={ui.tooltip}>
          <PlusIcon />
        </Button>
        <Button variant="outline" size="icon-xs" aria-label={ui.tooltip}>
          <PlusIcon />
        </Button>
        <Button variant="outline" size="xs">
          {text.secondary}
        </Button>
      </Row>
      <Row name="Badge">
        <Badge>{text.badge}</Badge>
        <Badge variant="secondary">{text.badge}</Badge>
        <Badge variant="outline">{text.tag}</Badge>
        <Badge variant="success">{text.badge}</Badge>
        <Badge variant="warning">{text.badge}</Badge>
        <Badge variant="destructive">{text.badge}</Badge>
      </Row>
      <Row name="Toggle · chip">
        <Toggle variant="outline">{text.chip}</Toggle>
        <Toggle variant="outline" defaultPressed>
          {text.chip}
        </Toggle>
        <Button variant="outline" size="sm">
          {text.chip}
          <XIcon data-icon="inline-end" />
          <span className="sr-only">{ui.remove}</span>
        </Button>
      </Row>
      <Row name="Field · Input">
        <Field className="w-full max-w-sm">
          <FieldLabel htmlFor={`${id}-email`}>{text.field}</FieldLabel>
          <Input id={`${id}-email`} type="email" placeholder={text.field} />
          <FieldDescription>{text.help}</FieldDescription>
        </Field>
        <Field className="w-full max-w-sm" data-invalid>
          <FieldLabel htmlFor={`${id}-email-bad`}>{text.field}</FieldLabel>
          <Input id={`${id}-email-bad`} type="email" defaultValue={text.chip} aria-invalid />
          <FieldError>{text.error}</FieldError>
        </Field>
      </Row>
      <Row name="Field · Textarea">
        <Field className="w-full max-w-sm">
          <FieldLabel htmlFor={`${id}-message`}>{text.field}</FieldLabel>
          <Textarea id={`${id}-message`} rows={4} placeholder={text.field} />
        </Field>
        <Field className="w-full max-w-sm" data-invalid>
          <FieldLabel htmlFor={`${id}-message-bad`}>{text.field}</FieldLabel>
          <Textarea id={`${id}-message-bad`} rows={4} defaultValue={text.chip} aria-invalid />
          <FieldError>{text.error}</FieldError>
        </Field>
      </Row>
      <Row name="Select">
        <Field className="w-full max-w-sm">
          <FieldLabel>{text.select}</FieldLabel>
          <Select
            items={specimen.sizes.map((size) => ({ value: size, label: `${size} · ${text.chip}` }))}
          >
            <SelectTrigger className="w-full">
              <SelectValue placeholder={text.option} />
            </SelectTrigger>
            <SelectContent>
              {specimen.sizes.map((size) => (
                <SelectItem key={size} value={size}>
                  {`${size} · ${text.chip}`}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
      </Row>
      <Row name="NativeSelect · NumberField">
        <Field className="w-full max-w-sm">
          <FieldLabel htmlFor={`${id}-native`}>{text.select}</FieldLabel>
          <NativeSelect id={`${id}-native`} defaultValue="M">
            {specimen.sizes.map((size) => (
              <NativeSelectOption key={size} value={size}>
                {`${size} · ${text.chip}`}
              </NativeSelectOption>
            ))}
          </NativeSelect>
        </Field>
        <NumberField defaultValue={1} min={1} max={10}>
          <NumberFieldGroup aria-label={ui.quantity}>
            <NumberFieldDecrement label={ui.decrease} />
            <NumberFieldInput aria-label={ui.quantity} />
            <NumberFieldIncrement label={ui.increase} />
          </NumberFieldGroup>
        </NumberField>
        <NumberField defaultValue={2} min={0}>
          <NumberFieldInput variant="field" aria-label={ui.quantity} />
        </NumberField>
      </Row>
      <Row name="Checkbox · Radio · Switch">
        <div className="flex w-full max-w-sm flex-col gap-3">
          <Label variant="choice">
            <Checkbox defaultChecked />
            {text.checkbox}
          </Label>
          <Label variant="choice">
            <Checkbox />
            {text.checkbox}
          </Label>
          <Field orientation="horizontal">
            <Switch id={`${id}-s1`} defaultChecked />
            <Label htmlFor={`${id}-s1`}>{text.switchLabel}</Label>
          </Field>
        </div>
        <FieldSet className="w-full max-w-sm">
          <FieldLegend variant="label">{text.radio}</FieldLegend>
          <RadioGroup>
            <Label variant="choice">
              <RadioGroupItem name={`${id}-r`} value="a" defaultChecked />
              {text.chip}
            </Label>
            <Label variant="choice">
              <RadioGroupItem name={`${id}-r`} value="b" />
              {text.tag}
            </Label>
            <Label variant="choice">
              <RadioGroupItem name={`${id}-r`} value="c" disabled />
              {text.badge}
            </Label>
          </RadioGroup>
        </FieldSet>
      </Row>
      <Row name="Radio cards · card · option">
        <FieldSet className="w-full max-w-sm">
          <FieldLegend variant="label">{text.radio}</FieldLegend>
          <RadioGroup className="gap-3">
            <Label variant="card">
              <RadioGroupItem name={`${id}-rc`} value="a" defaultChecked />
              <span className="min-w-0 flex-1">{text.chip}</span>
            </Label>
            <Label variant="card">
              <RadioGroupItem name={`${id}-rc`} value="b" />
              <span className="min-w-0 flex-1">{text.tag}</span>
            </Label>
          </RadioGroup>
        </FieldSet>
        <FieldSet className="w-full max-w-sm">
          <FieldLegend variant="label">{text.radio}</FieldLegend>
          <RadioGroup>
            <Label variant="option">
              <RadioGroupItem name={`${id}-ro`} value="a" defaultChecked />
              <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                <span className="font-medium">{text.chip}</span>
                <span className="text-xs leading-4 text-muted-foreground">{text.tag}</span>
              </span>
              <span className="figure font-medium">$0.00</span>
            </Label>
            <Label variant="option">
              <RadioGroupItem name={`${id}-ro`} value="b" />
              <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                <span className="font-medium">{text.badge}</span>
                <span className="text-xs leading-4 text-muted-foreground">{text.tag}</span>
              </span>
              <span className="figure font-medium">$20.00</span>
            </Label>
          </RadioGroup>
        </FieldSet>
      </Row>
      <Row name="Tabs">
        <Tabs defaultValue="one" className="w-full">
          <TabsList aria-label={ui.tabs}>
            <TabsTrigger value="one">{text.tab}</TabsTrigger>
            <TabsTrigger value="two">{text.accordion}</TabsTrigger>
            <TabsTrigger value="three">{text.select}</TabsTrigger>
          </TabsList>
          <TabsContent value="one">{text.body}</TabsContent>
          <TabsContent value="two">{text.help}</TabsContent>
          <TabsContent value="three">{text.error}</TabsContent>
        </Tabs>
        <Tabs defaultValue="one" className="w-full">
          <TabsList variant="line" aria-label={ui.tabs}>
            <TabsTrigger value="one">{text.tab}</TabsTrigger>
            <TabsTrigger value="two">{text.select}</TabsTrigger>
          </TabsList>
        </Tabs>
      </Row>
      <Row name="Navigation menu">
        <MegaMenu
          extraLinks={{}}
          promos={{}}
          categories={[
            {
              uid: `${id}-nav-1`,
              name: text.crumb,
              path: "/",
              children: [
                {
                  uid: `${id}-nav-2`,
                  name: text.tab,
                  path: "/",
                  children: [{ uid: `${id}-nav-3`, name: text.tag, path: "/", children: [] }],
                },
              ],
            },
            { uid: `${id}-nav-4`, name: text.badge, path: "/", children: [] },
          ]}
        />
      </Row>
      <Row name="Accordion">
        <Accordion className="w-full" defaultValue={[`${id}-1`]}>
          <AccordionItem value={`${id}-1`}>
            <AccordionTrigger>{text.accordion}</AccordionTrigger>
            <AccordionContent>{text.body}</AccordionContent>
          </AccordionItem>
          <AccordionItem value={`${id}-2`}>
            <AccordionTrigger>{text.tab}</AccordionTrigger>
            <AccordionContent>{text.help}</AccordionContent>
          </AccordionItem>
        </Accordion>
      </Row>
      <Row name="Dialog · Sheet · Drawer · Popover · Toast">
        <Dialog>
          <DialogTrigger
            render={<Button variant="outline" />}
          >{`${ui.open}: Dialog`}</DialogTrigger>
          <DialogContent closeLabel={ui.close}>
            <DialogHeader>
              <DialogTitle>{text.title}</DialogTitle>
              <DialogDescription>{text.help}</DialogDescription>
            </DialogHeader>
            <p>{text.body}</p>
            <DialogFooter closeLabel={ui.close}>
              <Button variant="destructive">{text.danger}</Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
        <Sheet>
          <SheetTrigger render={<Button variant="outline" />}>{`${ui.open}: Sheet`}</SheetTrigger>
          <SheetContent closeLabel={ui.close}>
            <SheetHeader>
              <SheetTitle>{text.title}</SheetTitle>
              <SheetDescription>{text.help}</SheetDescription>
            </SheetHeader>
            <p className="px-4">{text.body}</p>
            <SheetFooter>
              <Button>{text.action}</Button>
            </SheetFooter>
          </SheetContent>
        </Sheet>
        <Drawer>
          <DrawerTrigger
            render={<Button variant="outline" />}
          >{`${ui.open}: Drawer`}</DrawerTrigger>
          <DrawerContent>
            <DrawerHeader>
              <DrawerTitle>{text.title}</DrawerTitle>
              <DrawerDescription>{text.help}</DrawerDescription>
            </DrawerHeader>
            <p className="px-4 pb-4">{text.body}</p>
          </DrawerContent>
        </Drawer>
        <Popover>
          <PopoverTrigger
            render={<Button variant="outline" />}
          >{`${ui.open}: Popover`}</PopoverTrigger>
          <PopoverContent>
            <PopoverTitle>{text.tab}</PopoverTitle>
            <p>{text.body}</p>
          </PopoverContent>
        </Popover>
        <ToastDemo label={ui.toast} title={ui.toastTitle} description={ui.toastBody} />
      </Row>
      <Row name="Breadcrumb">
        <Breadcrumb label={ui.breadcrumb}>
          <BreadcrumbList>
            <BreadcrumbItem>
              <BreadcrumbLink href="#top">{text.crumb}</BreadcrumbLink>
            </BreadcrumbItem>
            <BreadcrumbSeparator />
            <BreadcrumbItem>
              <BreadcrumbLink href="#top">{text.tag}</BreadcrumbLink>
            </BreadcrumbItem>
            <BreadcrumbSeparator />
            <BreadcrumbItem>
              <BreadcrumbPage>{text.title}</BreadcrumbPage>
            </BreadcrumbItem>
          </BreadcrumbList>
        </Breadcrumb>
      </Row>
      <Row name="Pagination">
        <Pagination label={ui.pages}>
          <PaginationContent>
            <PaginationItem>
              <PaginationPrevious href="#top" text={ui.previous} label={ui.previousLabel} />
            </PaginationItem>
            {[1, 2, 3].map((page) => (
              <PaginationItem key={page}>
                <PaginationLink
                  href="#top"
                  current={page === 2}
                  aria-label={`${ui.pageLabel} ${page}`}
                >
                  {page}
                </PaginationLink>
              </PaginationItem>
            ))}
            <PaginationEllipsis>{ui.pageGap}</PaginationEllipsis>
            <PaginationItem>
              <PaginationNext text={ui.next} label={ui.nextLabel} />
            </PaginationItem>
          </PaginationContent>
        </Pagination>
      </Row>
      <Row name="Placeholder · LoadingRegion · Skeleton · Spinner">
        <div className="flex w-full max-w-sm flex-col gap-2">
          <h3 className="heading text-2xl">
            <Placeholder chars={14} />
          </h3>
          <p>
            <Placeholder chars={18} lines={3} />
          </p>
          <LoadingRegion label={ui.loading} className="min-h-40" />
          <Skeleton className="h-4 w-1/3" />
        </div>
        <Spinner label={ui.loading} className="size-6" />
        <Spinner />
      </Row>
    </div>
  );
}

function Scheme({ theme }: { theme: "light" | "dark" }) {
  return (
    <div data-theme={theme} className="flex min-w-0 flex-col gap-8 p-4 md:p-8">
      <p className="figure-sm text-muted-foreground">{`data-theme="${theme}"`}</p>
      <Specimens text={specimen.short} id={`${theme}-short`} />
      <Specimens text={specimen.long} id={`${theme}-long`} />
    </div>
  );
}

export default function DesignPreviewPage() {
  return (
    <>
      <TooltipProvider>
        <main id="top" data-template="design-preview" className="grid xl:grid-cols-2">
          <Scheme theme="light" />
          <Scheme theme="dark" />
        </main>
      </TooltipProvider>
    </>
  );
}
