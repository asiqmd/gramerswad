import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { requireStaff } from "@/lib/session";
import { availableQty } from "@/lib/inventory";
import { PageHeader } from "@/components/admin/ui";
import { ProductForm, type ProductFormData } from "./product-form";

export async function generateMetadata({ params }: PageProps<"/admin/products/[id]">): Promise<Metadata> {
  const { id } = await params;
  return { title: id === "new" ? "Add product" : "Edit product" };
}

export default async function ProductEditPage({ params }: PageProps<"/admin/products/[id]">) {
  await requireStaff(["OWNER", "MANAGER"]);
  const { id: rawId } = await params;
  const isNew = rawId === "new";
  const id = isNew ? null : Number(rawId);
  if (!isNew && !Number.isInteger(id)) notFound();

  const [categories, brands, product] = await Promise.all([
    db.category.findMany({ orderBy: [{ sortOrder: "asc" }, { name: "asc" }], select: { id: true, name: true, nameEn: true, parentId: true } }),
    db.brand.findMany({ orderBy: { name: "asc" }, select: { id: true, name: true } }),
    id
      ? db.product.findUnique({
          where: { id },
          include: {
            images: { orderBy: { sortOrder: "asc" } },
            variants: {
              orderBy: { sortOrder: "asc" },
              include: {
                _count: { select: { orderItems: true } },
                comboItems: { include: { componentVariant: { include: { product: { select: { name: true, nameEn: true, images: { take: 1, orderBy: { sortOrder: "asc" } } } } } } } },
              },
            },
          },
        })
      : null,
  ]);
  if (id && !product) notFound();

  const data: ProductFormData = product
    ? {
        id: product.id,
        name: product.name,
        nameEn: product.nameEn ?? "",
        slug: product.slug,
        categoryId: product.categoryId,
        brandId: product.brandId,
        shortDescription: product.shortDescription ?? "",
        description: product.description,
        isActive: product.isActive,
        isFeatured: product.isFeatured,
        isBestSeller: product.isBestSeller,
        isNew: product.isNew,
        freeDelivery: product.freeDelivery,
        isCombo: product.isCombo,
        origin: product.origin ?? "",
        ingredients: product.ingredients ?? "",
        shelfLife: product.shelfLife ?? "",
        storage: product.storage ?? "",
        bstiNumber: product.bstiNumber ?? "",
        seoTitle: product.seoTitle ?? "",
        seoDescription: product.seoDescription ?? "",
        sortOrder: product.sortOrder,
        images: product.images.map((i) => ({ url: i.url, alt: i.alt ?? "" })),
        variants: product.variants
          .filter((v) => v.isActive || !v.sku.includes("-OLD-"))
          .map((v) => ({
            key: `v${v.id}`,
            id: v.id,
            label: v.label,
            sku: v.sku,
            price: String(v.price / 100),
            compareAtPrice: v.compareAtPrice ? String(v.compareAtPrice / 100) : "",
            weightGrams: String(v.weightGrams),
            lowStockThreshold: String(v.lowStockThreshold),
            isActive: v.isActive,
            openingStock: "",
            stock: product.isCombo ? availableQty(v, v.comboItems.map((c) => ({ quantity: c.quantity, componentVariant: c.componentVariant }))) : v.stockOnHand - v.stockReserved,
            onHand: v.stockOnHand,
            hasOrders: v._count.orderItems > 0,
          })),
        combo: (product.variants[0]?.comboItems ?? []).map((c) => ({
          variantId: c.componentVariantId,
          quantity: c.quantity,
          productName: c.componentVariant.product.nameEn ? `${c.componentVariant.product.name} · ${c.componentVariant.product.nameEn}` : c.componentVariant.product.name,
          label: c.componentVariant.label,
          sku: c.componentVariant.sku,
          price: c.componentVariant.price,
          image: c.componentVariant.product.images[0]?.url ?? null,
        })),
      }
    : {
        id: null,
        name: "",
        nameEn: "",
        slug: "",
        categoryId: categories[0]?.id ?? 0,
        brandId: null,
        shortDescription: "",
        description: "",
        isActive: true,
        isFeatured: false,
        isBestSeller: false,
        isNew: true,
        freeDelivery: false,
        isCombo: false,
        origin: "",
        ingredients: "",
        shelfLife: "",
        storage: "",
        bstiNumber: "",
        seoTitle: "",
        seoDescription: "",
        sortOrder: 0,
        images: [],
        variants: [{ key: "n1", id: null, label: "", sku: "", price: "", compareAtPrice: "", weightGrams: "500", lowStockThreshold: "5", isActive: true, openingStock: "", stock: 0, onHand: 0, hasOrders: false }],
        combo: [],
      };

  return (
    <>
      <PageHeader back={{ href: "/admin/products", label: "Products" }} title={product ? product.name : "Add product"} subtitle={product ? <a href={`/products/${product.slug}`} target="_blank" rel="noreferrer" className="hover:underline">/products/{product.slug}</a> : "Bangla name and description are shown in the shop."} />
      <ProductForm data={data} categories={categories} brands={brands} />
    </>
  );
}
