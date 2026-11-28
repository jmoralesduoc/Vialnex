import { ChipsLista, type ItemChip } from "../../components/ui";
import { esModuloConocido, nombreModulo, ordenarIdsModulos } from "../../routes/modulos";

interface ChipsModulosProps {
  ids: string[];
  /** Cuántos se ven antes de «+N más». Si sobra solo uno, se muestran todos. */
  limite?: number;
  vacio?: string;
}

/** Los módulos de un rol o de una persona como etiquetas, en el mismo orden que el menú lateral. */
export function ChipsModulos({ ids, limite = 3, vacio = "Sin módulos" }: ChipsModulosProps) {
  const items: ItemChip[] = ordenarIdsModulos(ids).map((id) =>
    esModuloConocido(id)
      ? { clave: id, texto: nombreModulo(id) }
      : { clave: id, texto: id, apagado: true, titulo: "La web no usa este módulo" },
  );
  return <ChipsLista items={items} limite={limite} vacio={vacio} nombreLista="módulos" className="min-w-[12rem] max-w-md" />;
}
