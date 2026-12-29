import { useState, type FormEvent } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { Plus, Trash2, Tags, Package, Ruler } from "lucide-react";
import { toast } from "sonner";
import { PageHeader } from "@/components/common";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useBusiness } from "@/lib/store";

export const Route = createFileRoute("/configuracion")({
  head: () => ({ meta: [{ title: "Configuración · AlFaro Mayorista" }] }),
  component: ConfigurationPage,
});

type CatalogKey = "categories" | "presentations" | "baseUnits";
const catalogSections: Array<{ key: CatalogKey; title: string; description: string; icon: typeof Tags; label: string }> = [
  { key: "categories", title: "Categorías", description: "Clasificación de los productos del mayorista.", icon: Tags, label: "Nueva categoría" },
  { key: "presentations", title: "Presentaciones comerciales", description: "Cómo se recibe o vende cada producto: bolsa, pomo, caja…", icon: Package, label: "Nueva presentación" },
  { key: "baseUnits", title: "Unidades base", description: "Unidad utilizada para expresar equivalencias y controlar cantidades.", icon: Ruler, label: "Nueva unidad" },
];

function CatalogEditor({ section, values, onAdd, onRemove, usedValues }: {
  section: (typeof catalogSections)[number];
  values: string[];
  onAdd: (value: string) => void;
  onRemove: (value: string) => void;
  usedValues: string[];
}) {
  const [value, setValue] = useState("");
  function submit(event: FormEvent) {
    event.preventDefault();
    const normalized = value.trim();
    if (!normalized) return;
    if (values.some((item) => item.toLocaleLowerCase("es") === normalized.toLocaleLowerCase("es"))) {
      toast.error("Esa opción ya existe.");
      return;
    }
    onAdd(normalized);
    setValue("");
    toast.success("Opción añadida.");
  }
  const Icon = section.icon;
  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="flex items-center gap-2 text-base"><Icon className="h-4 w-4" />{section.title}</CardTitle>
        <CardDescription>{section.description}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        <form onSubmit={submit} className="flex gap-2">
          <div className="min-w-0 flex-1">
            <Label className="sr-only" htmlFor={section.key}>{section.label}</Label>
            <Input id={section.key} value={value} onChange={(event) => setValue(event.target.value)} placeholder={section.label} />
          </div>
          <Button type="submit" size="icon" aria-label={section.label}><Plus className="h-4 w-4" /></Button>
        </form>
        <div className="divide-y rounded-lg border">
          {values.map((item) => {
            const inUse = usedValues.includes(item);
            return (
              <div key={item} className="flex items-center justify-between gap-3 px-3 py-2.5 text-sm">
                <span className="min-w-0 truncate">{item}{inUse && <span className="ml-2 text-xs text-muted-foreground">En uso</span>}</span>
                <Button type="button" size="icon" variant="ghost" disabled={inUse} aria-label={"Eliminar " + item} onClick={() => onRemove(item)}>
                  <Trash2 className="h-4 w-4" />
                </Button>
              </div>
            );
          })}
          {!values.length && <p className="p-3 text-sm text-muted-foreground">Todavía no hay opciones.</p>}
        </div>
      </CardContent>
    </Card>
  );
}

function ConfigurationPage() {
  const { state, actions } = useBusiness();
  const options = state.settings.catalogOptions;
  function change(key: CatalogKey, next: string[]) {
    actions.updateCatalogOptions({ ...options, [key]: next });
  }
  const used = {
    categories: state.products.map((item) => item.category),
    presentations: state.products.map((item) => item.presentation),
    baseUnits: state.products.map((item) => item.baseUnit),
  };
  return (
    <div className="space-y-5">
      <PageHeader title="Configuración" description="Administra las listas que utiliza el catálogo de productos." />
      <div className="grid gap-4 xl:grid-cols-2">
        {catalogSections.map((section) => (
          <CatalogEditor
            key={section.key}
            section={section}
            values={options[section.key]}
            usedValues={used[section.key]}
            onAdd={(value) => change(section.key, [...options[section.key], value])}
            onRemove={(value) => change(section.key, options[section.key].filter((item) => item !== value))}
          />
        ))}
      </div>
      <p className="text-xs text-muted-foreground">Las opciones utilizadas por productos existentes no se pueden eliminar para evitar alterar su clasificación. Los cambios se guardan en este dispositivo.</p>
    </div>
  );
}
