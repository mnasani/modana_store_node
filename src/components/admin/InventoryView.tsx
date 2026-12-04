import { useMemo, useRef, useState } from 'react';
import {
  Barcode,
  Building2,
  Check,
  FileText,
  ImagePlus,
  Layers,
  PackagePlus,
  Palette,
  Pencil,
  Percent,
  Plus,
  Printer,
  RefreshCw,
  Ruler,
  Search,
  Sparkles,
  Tag,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  Branch,
  CATEGORY_SUBTYPES,
  DEFAULT_STORE_CATEGORIES,
  PRODUCT_IMAGES,
  Product,
  ProductColorOption,
  ProductVariant,
  SizeGroup,
  StoreCategoryConfig,
  StoreSettings,
  getEffectivePrice,
  getProductPriceRange,
  getVariantEffectivePrice,
} from '../../types';
import { ProductImage } from '../ProductImage';
import { apiRequest, uploadProductImageFile } from '../../lib/api';

interface InventoryViewProps {
  products: Product[];
  sizeGroups: SizeGroup[];
  productColors: ProductColorOption[];
  branches?: Branch[];
  settings: StoreSettings;
  getToken: () => Promise<string>;
  lowStockOnly?: boolean;
  onLowStockOnlyChange?: (val: boolean) => void;
  onDataChanged: () => void;
  onNotify: (msg: string, type?: 'success' | 'error') => void;
}

const PRESET_GALLERY = [
  { label: 'فستان سهرة', url: PRODUCT_IMAGES.womenDress },
  { label: 'ملابس نسائية', url: PRODUCT_IMAGES.womenTrousers },
  { label: 'بليزر رجالي', url: PRODUCT_IMAGES.mensBlazer },
  { label: 'طقم أطفال', url: PRODUCT_IMAGES.kidsOutfit },
  { label: 'أحذية وحقائب', url: PRODUCT_IMAGES.shoesBag },
];

function generateEan13(): string {
  const base = '628' + Math.floor(100000000 + Math.random() * 899999999).toString();
  let sum = 0;
  for (let i = 0; i < 12; i++) {
    sum += Number(base[i]) * (i % 2 === 0 ? 1 : 3);
  }
  const check = (10 - (sum % 10)) % 10;
  return `${base}${check}`;
}

function suggestSizeGroupId(
  groups: SizeGroup[],
  category: string,
  subType: string
): number | null {
  if (groups.length === 0) return null;
  const sub = subType.trim();
  const cat = category.trim();

  const exactSub = groups.find((g) => g.categoryHint === sub || g.name.includes(sub));
  if (exactSub) return exactSub.id;

  if (cat === 'أحذية') {
    const shoeGroup = groups.find((g) => g.categoryHint.includes('أحذية') || g.name.includes('أحذية'));
    if (shoeGroup) return shoeGroup.id;
  }
  if (cat === 'إكسسوارات') {
    const accGroup = groups.find((g) => g.categoryHint.includes('إكسسوار') || g.name.includes('موحد'));
    if (accGroup) return accGroup.id;
  }
  const catGroup = groups.find((g) => g.categoryHint === cat || g.name.includes(cat));
  if (catGroup) return catGroup.id;
  return groups[0].id;
}

export function InventoryView({
  products,
  sizeGroups,
  productColors,
  branches = [],
  settings,
  getToken,
  lowStockOnly = false,
  onLowStockOnlyChange,
  onDataChanged,
  onNotify,
}: InventoryViewProps) {
  const [subTab, setSubTab] = useState<'products' | 'sizes' | 'colors'>('products');
  const [search, setSearch] = useState('');
  const [branchFilter, setBranchFilter] = useState<string>('');
  const [targetBranchId, setTargetBranchId] = useState<string>('');
  const [localLowStockOnly, setLocalLowStockOnly] = useState(lowStockOnly);
  const isLowStockOnly = onLowStockOnlyChange ? lowStockOnly : localLowStockOnly;
  const setLowStockFilter = (val: boolean) => {
    if (onLowStockOnlyChange) onLowStockOnlyChange(val);
    else setLocalLowStockOnly(val);
  };

  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [barcodeLabelProduct, setBarcodeLabelProduct] = useState<Product | null>(null);

  // Product base fields
  const [code, setCode] = useState('');
  const [barcode, setBarcode] = useState('');
  const [name, setName] = useState('');
  const [category, setCategory] = useState('نسائي');
  const [subType, setSubType] = useState('فساتين');
  const [size, setSize] = useState('M');
  const [color, setColor] = useState('أسود');
  const [cost, setCost] = useState<number>(20);
  const [price, setPrice] = useState<number>(45);
  const [stock, setStock] = useState<number>(10);
  const [badge, setBadge] = useState<'عادي' | 'جديد' | 'عرض'>('جديد');
  const [discountPercent, setDiscountPercent] = useState<number>(0);
  const [imageUrl, setImageUrl] = useState<string>(PRODUCT_IMAGES.womenDress);
  const [details, setDetails] = useState<string>('');
  const [syncAccounting, setSyncAccounting] = useState<boolean>(true);
  const [uploadingImage, setUploadingImage] = useState(false);
  const [saving, setSaving] = useState(false);
  const [quickRestockingId, setQuickRestockingId] = useState<number | null>(null);

  // Variants Builder inside Product Modal
  const [activeSizeGroupId, setActiveSizeGroupId] = useState<number | null>(
    sizeGroups[0]?.id ?? null
  );
  const [selectedSizes, setSelectedSizes] = useState<string[]>(['S', 'M', 'L']);
  const [selectedColorNames, setSelectedColorNames] = useState<string[]>(['أسود']);
  const [customSizeInput, setCustomSizeInput] = useState('');
  const [quickColorName, setQuickColorName] = useState('');
  const [quickColorHex, setQuickColorHex] = useState('#111827');
  const [addingQuickColor, setAddingQuickColor] = useState(false);
  const [variants, setVariants] = useState<ProductVariant[]>([]);

  // Bulk pricing / discount tool on variants
  const [bulkScope, setBulkScope] = useState<'all' | 'size' | 'color'>('all');
  const [bulkScopeValue, setBulkScopeValue] = useState<string>('');
  const [bulkAction, setBulkAction] = useState<
    'set_price' | 'add_price' | 'sub_price' | 'set_discount' | 'set_stock'
  >('set_discount');
  const [bulkAmount, setBulkAmount] = useState<number>(10);

  // Master Attributes Manager state (Size Groups + Colors)
  const [newGroupName, setNewGroupName] = useState('');
  const [newGroupHint, setNewGroupHint] = useState('أحذية');
  const [newGroupSizesText, setNewGroupSizesText] = useState('');
  const [rangeStart, setRangeStart] = useState<number>(24);
  const [rangeEnd, setRangeEnd] = useState<number>(36);
  const [savingGroup, setSavingGroup] = useState(false);
  const [groupNewSizeInputs, setGroupNewSizeInputs] = useState<Record<number, string>>({});

  const [newColorName, setNewColorName] = useState('');
  const [newColorHex, setNewColorHex] = useState('#0F172A');
  const [savingColor, setSavingColor] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const storeCategories: StoreCategoryConfig[] = useMemo(() => {
    const raw =
      settings.storeCategories && settings.storeCategories.length > 0
        ? settings.storeCategories
        : DEFAULT_STORE_CATEGORIES;
    return [...raw].sort((a, b) => a.sortOrder - b.sortOrder);
  }, [settings.storeCategories]);

  const categorySubtypesMap = useMemo(() => {
    const map: Record<string, string[]> = {};
    for (const cat of storeCategories) {
      map[cat.name] = cat.subTypes && cat.subTypes.length > 0 ? cat.subTypes : ['عام'];
    }
    for (const [k, v] of Object.entries(CATEGORY_SUBTYPES)) {
      if (!map[k]) map[k] = v;
    }
    return map;
  }, [storeCategories]);

  const colorHexMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const c of productColors) {
      map.set(c.name, c.hexCode);
    }
    return map;
  }, [productColors]);

  const activeSizeGroup = useMemo(
    () => sizeGroups.find((g) => g.id === activeSizeGroupId) || sizeGroups[0] || null,
    [sizeGroups, activeSizeGroupId]
  );

  const getProductBranchStock = (p: Product, branchId: number): number => {
    if (!branchId || !p.branchStocks || p.branchStocks.length === 0) return p.stock;
    return p.branchStocks
      .filter((bs) => bs.branchId === branchId)
      .reduce((sum, bs) => sum + Math.max(0, bs.stock || 0), 0);
  };

  const getProductStockBreakdown = (p: Product): Array<{ branchId: number; name: string; stock: number }> => {
    if (!p.branchStocks || p.branchStocks.length === 0) return [];
    const byBranch = new Map<number, { branchId: number; name: string; stock: number }>();
    for (const bs of p.branchStocks) {
      const prev = byBranch.get(bs.branchId);
      if (prev) {
        prev.stock += bs.stock || 0;
      } else {
        byBranch.set(bs.branchId, {
          branchId: bs.branchId,
          name: bs.branchName,
          stock: bs.stock || 0,
        });
      }
    }
    return Array.from(byBranch.values());
  };

  const selectedBranchNum = branchFilter ? Number(branchFilter) : 0;

  const lowStockCount = useMemo(
    () =>
      products.filter(
        (p) => getProductBranchStock(p, selectedBranchNum) <= settings.lowStockThreshold
      ).length,
    [products, selectedBranchNum, settings.lowStockThreshold]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return products.filter((p) => {
      const effectiveStock = getProductBranchStock(p, selectedBranchNum);
      const matchStock = !isLowStockOnly || effectiveStock <= settings.lowStockThreshold;
      const matchQ =
        !q ||
        p.name.toLowerCase().includes(q) ||
        p.code.toLowerCase().includes(q) ||
        p.barcode.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q) ||
        p.color.toLowerCase().includes(q);
      return matchStock && matchQ;
    });
  }, [products, search, isLowStockOnly, selectedBranchNum, settings.lowStockThreshold]);

  const totalPieces = products.reduce(
    (s, p) => s + getProductBranchStock(p, selectedBranchNum),
    0
  );

  const buildInitialVariants = (
    sizesArr: string[],
    colorsArr: string[],
    basePrice: number,
    baseDisc: number,
    baseStock: number,
    skuPrefix: string
  ): ProductVariant[] => {
    const rows: ProductVariant[] = [];
    for (const col of colorsArr) {
      for (const sz of sizesArr) {
        rows.push({
          size: sz,
          color: col,
          colorHex: colorHexMap.get(col) || '#1E293B',
          sku: `${skuPrefix}-${sz}`,
          price: basePrice,
          discountPercent: baseDisc,
          stock: baseStock,
        });
      }
    }
    return rows;
  };

  const openCreateModal = () => {
    const nextCode = `MD-${Math.floor(100 + Math.random() * 899)}`;
    const activeCatObj = storeCategories.find((c) => c.active) || storeCategories[0];
    const defaultCat = activeCatObj?.name || 'نسائي';
    const defaultSub = (categorySubtypesMap[defaultCat] || ['عام'])[0];
    const suggestedGid = suggestSizeGroupId(sizeGroups, defaultCat, defaultSub);
    const suggestedGroup = sizeGroups.find((g) => g.id === suggestedGid) || sizeGroups[0];
    const initSizes = suggestedGroup ? suggestedGroup.sizes.slice(0, 3) : ['S', 'M', 'L'];
    const initColors = [productColors[0]?.name || 'أسود'];

    setEditingId(null);
    setCode(nextCode);
    setBarcode(generateEan13());
    setName('');
    setCategory(defaultCat);
    setSubType(defaultSub);
    setSize(initSizes.join('، '));
    setColor(initColors.join('، '));
    setCost(20);
    setPrice(45);
    setStock(initSizes.length * 4);
    setBadge('جديد');
    setDiscountPercent(0);
    setImageUrl(PRODUCT_IMAGES.womenDress);
    setDetails('');
    setSyncAccounting(true);
    setActiveSizeGroupId(suggestedGid);
    setSelectedSizes(initSizes);
    setSelectedColorNames(initColors);
    setVariants(buildInitialVariants(initSizes, initColors, 45, 0, 4, nextCode));
    const mainBranch = branches.find((b) => b.isMain) || branches[0];
    setTargetBranchId(mainBranch ? String(mainBranch.id) : '');
    setBulkScope('all');
    setBulkScopeValue('');
    setModalOpen(true);
  };

  const openEditModal = (p: Product) => {
    const existingVars = p.variants && p.variants.length > 0 ? p.variants : [];
    const uniqueSizes =
      existingVars.length > 0
        ? Array.from(new Set(existingVars.map((v) => v.size)))
        : p.size
            .split('،')
            .map((s) => s.trim())
            .filter(Boolean);
    const uniqueColors =
      existingVars.length > 0
        ? Array.from(new Set(existingVars.map((v) => v.color)))
        : p.color
            .split('،')
            .map((s) => s.trim())
            .filter(Boolean);

    const suggestedGid = suggestSizeGroupId(sizeGroups, p.category, p.subType);

    setEditingId(p.id);
    setCode(p.code);
    setBarcode(p.barcode);
    setName(p.name);
    setCategory(p.category);
    setSubType(p.subType);
    setSize(p.size);
    setColor(p.color);
    setCost(p.cost);
    setPrice(p.price);
    setStock(p.stock);
    setBadge((p.badge as 'عادي' | 'جديد' | 'عرض') || 'عادي');
    setDiscountPercent(p.discountPercent || 0);
    setImageUrl(p.imageUrl);
    setDetails(p.details || '');
    setSyncAccounting(false);
    setActiveSizeGroupId(suggestedGid);
    setSelectedSizes(uniqueSizes.length > 0 ? uniqueSizes : ['Free Size']);
    setSelectedColorNames(uniqueColors.length > 0 ? uniqueColors : ['أسود']);
    setVariants(
      existingVars.length > 0
        ? existingVars.map((v) => ({ ...v }))
        : buildInitialVariants(
            uniqueSizes.length > 0 ? uniqueSizes : [p.size || 'Free Size'],
            uniqueColors.length > 0 ? uniqueColors : [p.color || 'أسود'],
            p.price,
            p.badge === 'عرض' ? p.discountPercent : 0,
            p.stock,
            p.code
          )
    );
    setBulkScope('all');
    setBulkScopeValue('');
    setModalOpen(true);
  };

  const handleCategoryChange = (nextCat: string) => {
    setCategory(nextCat);
    const list = categorySubtypesMap[nextCat] || ['عام'];
    const nextSub = list[0];
    setSubType(nextSub);
    const gid = suggestSizeGroupId(sizeGroups, nextCat, nextSub);
    if (gid) {
      setActiveSizeGroupId(gid);
    }
  };

  const handleSubTypeChange = (nextSub: string) => {
    setSubType(nextSub);
    const gid = suggestSizeGroupId(sizeGroups, category, nextSub);
    if (gid) {
      setActiveSizeGroupId(gid);
    }
  };

  const toggleSizeSelection = (sz: string) => {
    setSelectedSizes((prev) =>
      prev.includes(sz) ? prev.filter((item) => item !== sz) : [...prev, sz]
    );
  };

  const toggleColorSelection = (colName: string) => {
    setSelectedColorNames((prev) =>
      prev.includes(colName) ? prev.filter((item) => item !== colName) : [...prev, colName]
    );
  };

  const handleAddCustomSize = () => {
    const clean = customSizeInput.trim();
    if (!clean) return;
    if (!selectedSizes.includes(clean)) {
      setSelectedSizes((prev) => [...prev, clean]);
    }
    setCustomSizeInput('');
  };

  const handleQuickAddColorToMaster = async () => {
    const clean = quickColorName.trim();
    if (!clean) return;
    setAddingQuickColor(true);
    try {
      const token = await getToken();
      await apiRequest('/api/admin/colors', {
        method: 'POST',
        token,
        body: { name: clean, hexCode: quickColorHex },
      });
      if (!selectedColorNames.includes(clean)) {
        setSelectedColorNames((prev) => [...prev, clean]);
      }
      setQuickColorName('');
      onDataChanged();
      onNotify(`تمت إضافة اللون "${clean}" إلى قائمة الألوان`, 'success');
    } catch (err: unknown) {
      onNotify(err instanceof Error ? err.message : 'تعذر إضافة اللون', 'error');
    } finally {
      setAddingQuickColor(false);
    }
  };

  const handleGenerateVariantMatrix = () => {
    if (selectedSizes.length === 0 || selectedColorNames.length === 0) {
      onNotify('يرجى اختيار مقاس واحد ولون واحد على الأقل لتوليد الجدول', 'error');
      return;
    }
    const existingMap = new Map<string, ProductVariant>();
    for (const v of variants) {
      existingMap.set(`${v.size}|||${v.color}`, v);
    }
    const nextRows: ProductVariant[] = [];
    for (const col of selectedColorNames) {
      for (const sz of selectedSizes) {
        const key = `${sz}|||${col}`;
        const prev = existingMap.get(key);
        if (prev) {
          nextRows.push({
            ...prev,
            colorHex: colorHexMap.get(col) || prev.colorHex || '#1E293B',
          });
        } else {
          nextRows.push({
            size: sz,
            color: col,
            colorHex: colorHexMap.get(col) || '#1E293B',
            sku: `${code}-${sz}`,
            price: Number(price) || 1,
            discountPercent: badge === 'عرض' ? Number(discountPercent) || 0 : 0,
            stock: 4,
          });
        }
      }
    }
    setVariants(nextRows);
    onNotify(`تم توليد ${nextRows.length} خيار (مقاس × لون) للمنتج`, 'success');
  };

  const handleApplyBulkToVariants = () => {
    if (variants.length === 0) {
      onNotify('قم بتوليد خيارات المقاسات والألوان أولاً', 'error');
      return;
    }
    if (bulkScope !== 'all' && !bulkScopeValue) {
      onNotify('يرجى تحديد المقاس أو اللون المستهدف أولاً', 'error');
      return;
    }
    let affected = 0;
    setVariants((prev) =>
      prev.map((v) => {
        const matches =
          bulkScope === 'all' ||
          (bulkScope === 'size' && v.size === bulkScopeValue) ||
          (bulkScope === 'color' && v.color === bulkScopeValue);
        if (!matches) return v;
        affected += 1;
        if (bulkAction === 'set_price') {
          return { ...v, price: Math.max(0.01, Number(bulkAmount.toFixed(2))) };
        }
        if (bulkAction === 'add_price') {
          return { ...v, price: Math.max(0.01, Number((v.price + bulkAmount).toFixed(2))) };
        }
        if (bulkAction === 'sub_price') {
          return { ...v, price: Math.max(0.01, Number((v.price - bulkAmount).toFixed(2))) };
        }
        if (bulkAction === 'set_discount') {
          return { ...v, discountPercent: Math.min(95, Math.max(0, Number(bulkAmount) || 0)) };
        }
        return { ...v, stock: Math.max(0, Math.floor(bulkAmount)) };
      })
    );
    onNotify(`تم تطبيق التعديل على ${affected} خيار بنجاح`, 'success');
  };

  const variantSizesInModal = useMemo(
    () => Array.from(new Set(variants.map((v) => v.size))),
    [variants]
  );
  const variantColorsInModal = useMemo(
    () => Array.from(new Set(variants.map((v) => v.color))),
    [variants]
  );
  const computedVariantsTotalStock = useMemo(
    () => variants.reduce((sum, v) => sum + Math.max(0, Math.floor(v.stock || 0)), 0),
    [variants]
  );

  const handleFileUpload = async (file: File | undefined) => {
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      onNotify('يرجى اختيار ملف صورة صالح (JPG, PNG, WEBP)', 'error');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      onNotify('حجم الصورة يجب ألا يتجاوز 5 ميغابايت', 'error');
      return;
    }
    setUploadingImage(true);
    try {
      const token = await getToken();
      const res = await uploadProductImageFile(file, token);
      setImageUrl(res.imageUrl);
      onNotify('تم رفع صورة المنتج من جهازك بنجاح', 'success');
    } catch (err: unknown) {
      onNotify(err instanceof Error ? err.message : 'تعذر رفع الصورة', 'error');
    } finally {
      setUploadingImage(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const token = await getToken();
      const effectiveVariants =
        variants.length > 0
          ? variants
          : buildInitialVariants(
              selectedSizes.length > 0 ? selectedSizes : [size || 'Free Size'],
              selectedColorNames.length > 0 ? selectedColorNames : [color || 'أسود'],
              Number(price),
              badge === 'عرض' ? Number(discountPercent) : 0,
              Number(stock),
              code
            );

      const summarySizes = Array.from(new Set(effectiveVariants.map((v) => v.size))).join('، ');
      const summaryColors = Array.from(new Set(effectiveVariants.map((v) => v.color))).join('، ');
      const totalStockFromVariants = effectiveVariants.reduce(
        (sum, v) => sum + Math.max(0, Math.floor(v.stock || 0)),
        0
      );

      const payload = {
        code,
        barcode,
        name,
        category,
        subType,
        size: summarySizes || size || 'Free Size',
        color: summaryColors || color || 'أسود',
        cost: Number(cost),
        price: Number(price),
        stock: effectiveVariants.length > 0 ? totalStockFromVariants : Number(stock),
        badge,
        discountPercent: badge === 'عرض' ? Number(discountPercent) : 0,
        imageUrl,
        details: details.trim(),
        syncAccounting,
        branchId: !editingId && targetBranchId ? Number(targetBranchId) : undefined,
        variants: effectiveVariants,
      };

      if (editingId) {
        await apiRequest(`/api/admin/products/${editingId}`, {
          method: 'PUT',
          token,
          body: payload,
        });
        onNotify('تم تحديث بيانات المنتج والمقاسات والألوان بنجاح', 'success');
      } else {
        await apiRequest('/api/admin/products', {
          method: 'POST',
          token,
          body: payload,
        });
        onNotify('تمت إضافة المنتج الجديد مع كافة خياراته إلى المخزون', 'success');
      }
      setModalOpen(false);
      onDataChanged();
    } catch (err: unknown) {
      onNotify(err instanceof Error ? err.message : 'تعذر حفظ المنتج', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleQuickRestock = async (p: Product) => {
    setQuickRestockingId(p.id);
    try {
      const token = await getToken();
      const amount = Math.max(1, settings.quickRestockAmount || 10);
      const res = await apiRequest<{
        result: {
          productName: string;
          addedAmount: number;
          branchName: string;
          newTotalStock: number;
        };
      }>(`/api/admin/products/${p.id}/quick-restock`, {
        method: 'POST',
        token,
        body: {
          branchId: selectedBranchNum > 0 ? selectedBranchNum : undefined,
          amount,
        },
      });
      onDataChanged();
      onNotify(
        `تمت إضافة +${res.result.addedAmount} قطعة إلى "${res.result.productName}" (${res.result.branchName})`,
        'success'
      );
    } catch (err: unknown) {
      onNotify(err instanceof Error ? err.message : 'تعذر تزويد المخزون السريع', 'error');
    } finally {
      setQuickRestockingId(null);
    }
  };

  const handleDelete = async (id: number) => {
    try {
      const token = await getToken();
      await apiRequest(`/api/admin/products/${id}`, {
        method: 'DELETE',
        token,
      });
      onDataChanged();
      onNotify('تم حذف المنتج من المخزون', 'success');
    } catch (err: unknown) {
      onNotify(err instanceof Error ? err.message : 'تعذر حذف المنتج', 'error');
    }
  };

  // Master Size Groups handlers
  const handleGenerateNumericRange = () => {
    const start = Math.min(rangeStart, rangeEnd);
    const end = Math.max(rangeStart, rangeEnd);
    if (end - start > 60) {
      onNotify('يرجى تحديد نطاق لا يتجاوز 60 مقاساً في المرة الواحدة', 'error');
      return;
    }
    const nums: string[] = [];
    for (let i = start; i <= end; i++) {
      nums.push(String(i));
    }
    setNewGroupSizesText(nums.join(', '));
  };

  const handleCreateSizeGroup = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsedSizes = newGroupSizesText
      .split(/[,،\s]+/)
      .map((s) => s.trim())
      .filter(Boolean);
    if (!newGroupName.trim() || parsedSizes.length === 0) {
      onNotify('يرجى إدخال اسم القائمة ومقاس واحد على الأقل', 'error');
      return;
    }
    setSavingGroup(true);
    try {
      const token = await getToken();
      await apiRequest('/api/admin/size-groups', {
        method: 'POST',
        token,
        body: {
          name: newGroupName.trim(),
          categoryHint: newGroupHint.trim() || 'عام',
          sizes: parsedSizes,
        },
      });
      setNewGroupName('');
      setNewGroupSizesText('');
      onDataChanged();
      onNotify('تمت إضافة قائمة المقاسات بنجاح', 'success');
    } catch (err: unknown) {
      onNotify(err instanceof Error ? err.message : 'تعذر إضافة قائمة المقاسات', 'error');
    } finally {
      setSavingGroup(false);
    }
  };

  const handleAddSizeToGroup = async (group: SizeGroup) => {
    const val = (groupNewSizeInputs[group.id] || '').trim();
    if (!val) return;
    if (group.sizes.includes(val)) {
      onNotify('هذا المقاس موجود بالفعل في القائمة', 'error');
      return;
    }
    try {
      const token = await getToken();
      await apiRequest(`/api/admin/size-groups/${group.id}`, {
        method: 'PATCH',
        token,
        body: { sizes: [...group.sizes, val] },
      });
      setGroupNewSizeInputs((prev) => ({ ...prev, [group.id]: '' }));
      onDataChanged();
      onNotify(`تمت إضافة المقاس "${val}"`, 'success');
    } catch (err: unknown) {
      onNotify(err instanceof Error ? err.message : 'تعذر تحديث قائمة المقاسات', 'error');
    }
  };

  const handleRemoveSizeFromGroup = async (group: SizeGroup, sz: string) => {
    if (group.sizes.length <= 1) {
      onNotify('يجب أن تحتوي القائمة على مقاس واحد على الأقل', 'error');
      return;
    }
    try {
      const token = await getToken();
      await apiRequest(`/api/admin/size-groups/${group.id}`, {
        method: 'PATCH',
        token,
        body: { sizes: group.sizes.filter((s) => s !== sz) },
      });
      onDataChanged();
    } catch (err: unknown) {
      onNotify(err instanceof Error ? err.message : 'تعذر إزالة المقاس', 'error');
    }
  };

  const handleDeleteSizeGroup = async (id: number) => {
    try {
      const token = await getToken();
      await apiRequest(`/api/admin/size-groups/${id}`, { method: 'DELETE', token });
      onDataChanged();
      onNotify('تم حذف قائمة المقاسات', 'success');
    } catch (err: unknown) {
      onNotify(err instanceof Error ? err.message : 'تعذر حذف القائمة', 'error');
    }
  };

  // Master Colors handlers
  const handleCreateColor = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newColorName.trim()) return;
    setSavingColor(true);
    try {
      const token = await getToken();
      await apiRequest('/api/admin/colors', {
        method: 'POST',
        token,
        body: { name: newColorName.trim(), hexCode: newColorHex },
      });
      setNewColorName('');
      onDataChanged();
      onNotify('تمت إضافة اللون إلى القائمة المعتمدة بنجاح', 'success');
    } catch (err: unknown) {
      onNotify(err instanceof Error ? err.message : 'تعذر إضافة اللون', 'error');
    } finally {
      setSavingColor(false);
    }
  };

  const handleDeleteColor = async (id: number) => {
    try {
      const token = await getToken();
      await apiRequest(`/api/admin/colors/${id}`, { method: 'DELETE', token });
      onDataChanged();
      onNotify('تم حذف اللون من القائمة', 'success');
    } catch (err: unknown) {
      onNotify(err instanceof Error ? err.message : 'تعذر حذف اللون', 'error');
    }
  };

  return (
    <div className="space-y-5">
      {/* Sub-navigation between Products Table, Size Groups & Master Color Lists */}
      <div className="bg-white p-2 rounded-xl border border-slate-200 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setSubTab('products')}
            className={`px-4 py-2 rounded-lg text-xs font-bold transition inline-flex items-center gap-1.5 cursor-pointer ${
              subTab === 'products'
                ? 'bg-slate-900 text-white'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            <Layers className="w-4 h-4" />
            المنتجات والمخزون ({products.length})
          </button>
          <button
            type="button"
            onClick={() => setSubTab('sizes')}
            className={`px-4 py-2 rounded-lg text-xs font-bold transition inline-flex items-center gap-1.5 cursor-pointer ${
              subTab === 'sizes'
                ? 'bg-rose-700 text-white'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            <Ruler className="w-4 h-4" />
            قوائم المقاسات ({sizeGroups.length})
          </button>
          <button
            type="button"
            onClick={() => setSubTab('colors')}
            className={`px-4 py-2 rounded-lg text-xs font-bold transition inline-flex items-center gap-1.5 cursor-pointer ${
              subTab === 'colors'
                ? 'bg-rose-700 text-white'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            <Palette className="w-4 h-4" />
            الألوان المعتمدة ({productColors.length})
          </button>
        </div>

        <div className="flex items-center gap-3 px-2">
          <span className="text-xs text-slate-500 tabular-nums hidden sm:inline">
            إجمالي القطع: <strong className="text-rose-700">{totalPieces}</strong>
          </span>
          <button
            type="button"
            onClick={openCreateModal}
            className="px-4 py-2 rounded-lg bg-rose-700 hover:bg-rose-800 text-white text-xs font-bold transition flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            إضافة منتج جديد
          </button>
        </div>
      </div>

      {subTab === 'sizes' ? (
        <div className="bg-white p-5 rounded-xl border border-slate-200 space-y-5">
          {/* Size Groups Manager */}
            <div className="border-b border-slate-100 pb-3">
              <h3 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
                <Ruler className="w-4 h-4 text-rose-700" />
                قوائم المقاسات حسب نوع المنتج (ملابس، بنطلون، أحذية أطفال/نساء/رجال)
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                أدخل مجموعات المقاسات مسبقاً أو ولّد نطاقاً رقمياً (مثلاً: أحذية أطفال من 24 إلى 36) لاستخدامها عند إضافة أي منتج
              </p>
            </div>

            {/* Create new size group */}
            <form
              onSubmit={handleCreateSizeGroup}
              className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3"
            >
              <p className="text-xs font-extrabold text-slate-900">إضافة قائمة مقاسات جديدة</p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">
                    اسم القائمة
                  </label>
                  <input
                    type="text"
                    required
                    value={newGroupName}
                    onChange={(e) => setNewGroupName(e.target.value)}
                    placeholder="مثال: أحذية رياضية خاصة"
                    className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">
                    مخصصة لفئة / تصنيف
                  </label>
                  <select
                    value={newGroupHint}
                    onChange={(e) => setNewGroupHint(e.target.value)}
                    className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg text-xs"
                  >
                    <option value="ملابس">ملابس عامة</option>
                    <option value="بنطلون">بنطلون</option>
                    <option value="أحذية أطفال">أحذية أطفال</option>
                    <option value="أحذية نسائية">أحذية نسائية</option>
                    <option value="أحذية رجالية">أحذية رجالية</option>
                    <option value="إكسسوارات">إكسسوارات</option>
                    <option value="عام">عام</option>
                  </select>
                </div>
              </div>

              {/* Numeric Range Generator */}
              <div className="p-3 rounded-lg bg-white border border-slate-200 flex flex-wrap items-center gap-2 text-xs">
                <span className="font-bold text-slate-700">توليد نطاق رقمي سريع:</span>
                <label className="inline-flex items-center gap-1 text-[11px] text-slate-500">
                  من
                  <input
                    type="number"
                    value={rangeStart}
                    onChange={(e) => setRangeStart(Number(e.target.value))}
                    className="w-16 px-2 py-1 border border-slate-200 rounded font-mono text-center text-slate-900 font-bold"
                  />
                </label>
                <label className="inline-flex items-center gap-1 text-[11px] text-slate-500">
                  إلى
                  <input
                    type="number"
                    value={rangeEnd}
                    onChange={(e) => setRangeEnd(Number(e.target.value))}
                    className="w-16 px-2 py-1 border border-slate-200 rounded font-mono text-center text-slate-900 font-bold"
                  />
                </label>
                <button
                  type="button"
                  onClick={handleGenerateNumericRange}
                  className="px-3 py-1 rounded-md bg-slate-900 hover:bg-rose-700 text-white text-[11px] font-bold transition cursor-pointer"
                >
                  توليد الأرقام
                </button>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">
                  المقاسات (مفصولة بفاصلة أو مسافة)
                </label>
                <input
                  type="text"
                  dir="ltr"
                  required
                  value={newGroupSizesText}
                  onChange={(e) => setNewGroupSizesText(e.target.value)}
                  placeholder="24, 25, 26, 27, 28, 29, 30, 31, 32, 33, 34, 35, 36"
                  className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg text-xs font-mono text-left"
                />
              </div>

              <button
                type="submit"
                disabled={savingGroup}
                className="px-5 py-2 rounded-lg bg-rose-700 hover:bg-rose-800 disabled:opacity-60 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                {savingGroup ? 'جارٍ الحفظ...' : 'حفظ قائمة المقاسات'}
              </button>
            </form>

            {/* Existing Size Groups List */}
            <div className="space-y-3">
              {sizeGroups.map((group) => (
                <div
                  key={group.id}
                  className="p-4 rounded-xl border border-slate-200 bg-white space-y-2.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <h4 className="text-xs font-extrabold text-slate-900">{group.name}</h4>
                      <span className="text-[11px] text-slate-500">
                        مرتبط بفئة: <strong className="text-rose-700">{group.categoryHint}</strong> ·{' '}
                        {group.sizes.length} مقاسات
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleDeleteSizeGroup(group.id)}
                      title="حذف المجموعة"
                      className="p-1.5 rounded-lg border border-slate-200 text-slate-400 hover:text-rose-700 hover:border-rose-300 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <div className="flex flex-wrap gap-1.5">
                    {group.sizes.map((sz) => (
                      <span
                        key={sz}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-slate-100 text-slate-800 text-xs font-mono font-bold"
                      >
                        {sz}
                        <button
                          type="button"
                          onClick={() => handleRemoveSizeFromGroup(group, sz)}
                          aria-label={`إزالة ${sz}`}
                          className="text-slate-400 hover:text-rose-700 cursor-pointer"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </span>
                    ))}
                  </div>

                  <div className="flex items-center gap-2 pt-1">
                    <input
                      type="text"
                      value={groupNewSizeInputs[group.id] || ''}
                      onChange={(e) =>
                        setGroupNewSizeInputs((prev) => ({ ...prev, [group.id]: e.target.value }))
                      }
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handleAddSizeToGroup(group);
                        }
                      }}
                      placeholder="أضف مقاساً لهذه القائمة..."
                      className="flex-1 max-w-xs px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs font-mono"
                    />
                    <button
                      type="button"
                      onClick={() => handleAddSizeToGroup(group)}
                      className="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-[11px] font-bold cursor-pointer"
                    >
                      + إضافة مقاس
                    </button>
                  </div>
                </div>
              ))}
            </div>
        </div>
      ) : subTab === 'colors' ? (
        <div className="bg-white p-5 rounded-xl border border-slate-200 space-y-5">
          {/* Master Color List Manager */}
            <div className="border-b border-slate-100 pb-3">
              <h3 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
                <Palette className="w-4 h-4 text-rose-700" />
                قائمة الألوان المعتمدة للمنتجات
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                أضف الألوان ودرجاتها اللونية مرة واحدة ثم اختر منها بسهولة في بطاقة كل منتج
              </p>
            </div>

            <form
              onSubmit={handleCreateColor}
              className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3"
            >
              <p className="text-xs font-extrabold text-slate-900">إضافة لون جديد</p>
              <div className="flex items-center gap-2.5">
                <input
                  type="color"
                  value={newColorHex}
                  onChange={(e) => setNewColorHex(e.target.value)}
                  className="w-10 h-10 p-0.5 rounded-lg border border-slate-300 bg-white cursor-pointer shrink-0"
                  aria-label="اختيار درجة اللون"
                />
                <input
                  type="text"
                  required
                  value={newColorName}
                  onChange={(e) => setNewColorName(e.target.value)}
                  placeholder="اسم اللون (مثال: زيتي غامق، سماوي...)"
                  className="flex-1 px-3 py-2 bg-white border border-slate-200 rounded-lg text-xs"
                />
                <button
                  type="submit"
                  disabled={savingColor}
                  className="px-4 py-2 rounded-lg bg-rose-700 hover:bg-rose-800 disabled:opacity-60 text-white text-xs font-bold shrink-0 cursor-pointer"
                >
                  {savingColor ? '...' : 'إضافة'}
                </button>
              </div>
            </form>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 max-h-[560px] overflow-y-auto">
              {productColors.map((col) => (
                <div
                  key={col.id}
                  className="p-2.5 rounded-xl border border-slate-200 bg-white flex items-center justify-between gap-2"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span
                      className="w-6 h-6 rounded-full border border-slate-300 shrink-0 shadow-2xs"
                      style={{ backgroundColor: col.hexCode }}
                    />
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-slate-900 truncate">{col.name}</p>
                      <p className="text-[10px] font-mono text-slate-400">{col.hexCode}</p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleDeleteColor(col.id)}
                    aria-label={`حذف ${col.name}`}
                    className="p-1.5 rounded-lg text-slate-400 hover:text-rose-700 hover:bg-rose-50 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
        </div>
      ) : (
        <>
          {/* Toolbar */}
          <div className="bg-white p-4 rounded-xl border border-slate-200 flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-4">
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 flex-1">
              <div className="relative w-full sm:w-72">
                <Search className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="بحث بالاسم، الكود، اللون، أو الباركود..."
                  className="w-full pr-9 pl-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs focus:outline-none focus:border-slate-900"
                />
              </div>

              <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg self-start">
                <button
                  type="button"
                  onClick={() => setLowStockFilter(false)}
                  className={`px-3 py-1.5 rounded-md text-xs font-bold whitespace-nowrap transition cursor-pointer ${
                    !isLowStockOnly
                      ? 'bg-white text-slate-950 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  جميع المنتجات ({products.length})
                </button>
                <button
                  type="button"
                  onClick={() => setLowStockFilter(true)}
                  className={`px-3 py-1.5 rounded-md text-xs font-bold whitespace-nowrap transition cursor-pointer ${
                    isLowStockOnly
                      ? 'bg-amber-600 text-white shadow-xs'
                      : 'text-amber-800 hover:text-amber-950'
                  }`}
                >
                  مخزون منخفض ({lowStockCount})
                </button>
              </div>

              {branches.length > 0 && (
                <select
                  value={branchFilter}
                  onChange={(e) => setBranchFilter(e.target.value)}
                  aria-label="تصفية المخزون حسب الفرع"
                  className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-bold text-slate-800"
                >
                  <option value="">جميع الفروع (الإجمالي)</option>
                  {branches.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name}
                    </option>
                  ))}
                </select>
              )}
            </div>
          </div>

          {/* Inventory Table WITH Product Images, Barcodes & Variant Summaries */}
          <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-right border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-xs text-slate-500">
                    <th className="py-3 px-4 font-semibold">الصورة</th>
                    <th className="py-3 px-4 font-semibold">الكود والباركود</th>
                    <th className="py-3 px-4 font-semibold">المنتج</th>
                    <th className="py-3 px-4 font-semibold">القسم</th>
                    <th className="py-3 px-4 font-semibold">المقاسات والألوان المتاحة</th>
                    <th className="py-3 px-4 font-semibold">التكلفة</th>
                    <th className="py-3 px-4 font-semibold">سعر البيع</th>
                    <th className="py-3 px-4 font-semibold">المخزون</th>
                    <th className="py-3 px-4 font-semibold text-center">إجراءات</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {filtered.map((p) => {
                    const priceRange = getProductPriceRange(p);
                    const hasOffer = p.badge === 'عرض' && p.discountPercent > 0;
                    const pVariants = p.variants || [];
                    const uniqueColors = Array.from(
                      new Map(
                        pVariants.map((v) => [
                          v.color,
                          v.colorHex || colorHexMap.get(v.color) || '#1E293B',
                        ])
                      ).entries()
                    );
                    const hasVariantDiscount = pVariants.some((v) => v.discountPercent > 0);
                    return (
                      <tr key={p.id} className="hover:bg-slate-50/70 transition">
                        <td className="py-2.5 px-4">
                          <div className="w-12 h-12 rounded-lg overflow-hidden border border-slate-200 bg-slate-100">
                            <ProductImage src={p.imageUrl} alt={p.name} />
                          </div>
                        </td>
                        <td className="py-3 px-4 font-mono">
                          <p className="font-bold text-slate-800">{p.code}</p>
                          <p className="text-[11px] text-slate-500">{p.barcode}</p>
                        </td>
                        <td className="py-3 px-4">
                          <p className="font-bold text-slate-900">{p.name}</p>
                          <div className="flex items-center gap-1.5 flex-wrap mt-0.5">
                            {hasOffer && (
                              <span className="text-[10px] font-bold text-rose-700 bg-rose-50 px-1.5 py-0.5 rounded">
                                عرض {p.discountPercent}%
                              </span>
                            )}
                            {hasVariantDiscount && (
                              <span className="text-[10px] font-bold text-amber-800 bg-amber-50 px-1.5 py-0.5 rounded">
                                خصومات فئوية
                              </span>
                            )}
                            {p.badge === 'جديد' && (
                              <span className="text-[10px] font-bold text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded">
                                جديد
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="py-3 px-4 text-slate-600">
                          {p.category} · {p.subType}
                        </td>
                        <td className="py-3 px-4">
                          <div className="space-y-1">
                            <p className="font-mono font-bold text-slate-800">{p.size}</p>
                            {uniqueColors.length > 0 ? (
                              <div className="flex items-center gap-1.5 flex-wrap">
                                {uniqueColors.map(([cName, cHex]) => (
                                  <span
                                    key={cName}
                                    className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-slate-100 text-[10px] text-slate-700"
                                  >
                                    <span
                                      className="w-2.5 h-2.5 rounded-full border border-slate-300"
                                      style={{ backgroundColor: cHex }}
                                    />
                                    {cName}
                                  </span>
                                ))}
                                <span className="text-[10px] text-slate-400 font-semibold">
                                  ({pVariants.length} خيار)
                                </span>
                              </div>
                            ) : (
                              <p className="text-[11px] text-slate-500">{p.color}</p>
                            )}
                          </div>
                        </td>
                        <td className="py-3 px-4 font-mono tabular-nums text-slate-600">
                          {p.cost.toFixed(2)} {settings.currency}
                        </td>
                        <td className="py-3 px-4 font-mono tabular-nums">
                          <span className="font-bold text-rose-700">
                            {priceRange.hasMultiplePrices
                              ? `${priceRange.minPrice.toFixed(2)} - ${priceRange.maxPrice.toFixed(2)}`
                              : priceRange.minPrice.toFixed(2)}{' '}
                            {settings.currency}
                          </span>
                          {hasOffer && !priceRange.hasMultiplePrices && (
                            <span className="block text-[10px] text-slate-400 line-through">
                              {p.price.toFixed(2)}
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-4 font-mono tabular-nums font-bold">
                          {(() => {
                            const shownStock = getProductBranchStock(p, selectedBranchNum);
                            const breakdown = getProductStockBreakdown(p);
                            return (
                              <div className="space-y-0.5">
                                <span
                                  className={
                                    shownStock <= settings.lowStockThreshold
                                      ? 'text-rose-700'
                                      : 'text-emerald-700'
                                  }
                                >
                                  {shownStock} قطعة
                                </span>
                                {!selectedBranchNum && breakdown.length > 1 && (
                                  <p className="text-[10px] font-sans font-normal text-slate-500">
                                    {breakdown.map((b) => `${b.name}: ${b.stock}`).join(' · ')}
                                  </p>
                                )}
                              </div>
                            );
                          })()}
                        </td>
                        <td className="py-3 px-4">
                          {(() => {
                            const shownStock = getProductBranchStock(p, selectedBranchNum);
                            const isLowStock = shownStock <= settings.lowStockThreshold;
                            const restockQty = Math.max(1, settings.quickRestockAmount || 10);
                            return (
                              <div className="flex items-center justify-center gap-1.5">
                                {isLowStock && (
                                  <button
                                    type="button"
                                    disabled={quickRestockingId === p.id}
                                    onClick={() => handleQuickRestock(p)}
                                    title={`تزويد سريع للمخزون (+${restockQty} قطعة بضغطة واحدة)`}
                                    className="px-2 py-1.5 rounded-lg bg-amber-50 hover:bg-amber-600 text-amber-800 hover:text-white border border-amber-300 hover:border-amber-600 text-[11px] font-extrabold transition inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                                  >
                                    <PackagePlus className="w-3.5 h-3.5" />
                                    <span className="font-mono">+{restockQty}</span>
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() => setBarcodeLabelProduct(p)}
                                  title="طباعة ملصق الباركود"
                                  className="p-2 rounded-lg border border-slate-200 hover:border-slate-900 text-slate-600 hover:text-slate-950 transition cursor-pointer"
                                >
                                  <Barcode className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => openEditModal(p)}
                                  title="تعديل المنتج والخيارات"
                                  className="p-2 rounded-lg border border-slate-200 hover:border-slate-900 text-slate-600 hover:text-slate-950 transition cursor-pointer"
                                >
                                  <Pencil className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleDelete(p.id)}
                                  title="حذف"
                                  className="p-2 rounded-lg border border-slate-200 hover:border-rose-600 text-slate-500 hover:text-rose-700 transition cursor-pointer"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            );
                          })()}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}

      {/* Create / Edit Product Modal with Dynamic Size Groups, Color Swatches & Variant Pricing */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-4xl w-full border border-slate-200 shadow-2xl overflow-hidden max-h-[94vh] flex flex-col">
            <div className="px-6 py-4 bg-slate-50 border-b border-slate-200 flex items-center justify-between shrink-0">
              <h3 className="font-extrabold text-slate-900 text-sm">
                {editingId
                  ? 'تعديل بطاقة المنتج والمقاسات والألوان والأسعار'
                  : 'إضافة منتج جديد مع قوائم المقاسات والألوان والتسعير'}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-900 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSave} className="p-6 overflow-y-auto space-y-5">
              {/* Device Image Upload Section */}
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
                <div className="flex flex-col sm:flex-row items-center gap-4">
                  <div className="w-20 h-20 rounded-xl overflow-hidden border border-slate-200 bg-white shrink-0">
                    <ProductImage src={imageUrl} alt={name || 'صورة المنتج'} />
                  </div>
                  <div className="flex-1 space-y-2 w-full">
                    <p className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                      <ImagePlus className="w-4 h-4 text-rose-700" />
                      صورة المنتج (تظهر في المتجر، السلة، الكاشير، والمخزن)
                    </p>
                    <div className="flex flex-wrap items-center gap-2">
                      <input
                        ref={fileInputRef}
                        type="file"
                        accept="image/jpeg,image/png,image/webp,image/gif"
                        onChange={(e) => handleFileUpload(e.target.files?.[0])}
                        className="hidden"
                      />
                      <button
                        type="button"
                        disabled={uploadingImage}
                        onClick={() => fileInputRef.current?.click()}
                        className="px-3.5 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold transition inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <Upload className="w-3.5 h-3.5" />
                        {uploadingImage ? 'جارٍ الرفع...' : 'رفع صورة من الجهاز'}
                      </button>
                      {PRESET_GALLERY.map((item) => (
                        <button
                          key={item.label}
                          type="button"
                          onClick={() => setImageUrl(item.url)}
                          className={`px-2.5 py-1 rounded-md text-[11px] font-semibold border whitespace-nowrap shrink-0 cursor-pointer ${
                            imageUrl === item.url
                              ? 'border-rose-700 bg-rose-50 text-rose-800'
                              : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-100'
                          }`}
                        >
                          {item.label}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              </div>

              {/* Basic Identification */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">كود القطعة (SKU)</label>
                  <input
                    type="text"
                    required
                    value={code}
                    onChange={(e) => setCode(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-mono focus:outline-none focus:border-slate-900"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">باركود المنتج</label>
                  <div className="flex gap-1.5">
                    <input
                      type="text"
                      required
                      value={barcode}
                      onChange={(e) => setBarcode(e.target.value)}
                      className="flex-1 px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-mono focus:outline-none focus:border-slate-900"
                    />
                    <button
                      type="button"
                      onClick={() => setBarcode(generateEan13())}
                      title="توليد باركود تلقائي"
                      className="px-2.5 py-2 rounded-lg border border-slate-200 hover:bg-slate-100 text-slate-700 cursor-pointer"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">اسم القطعة / الموديل</label>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="مثال: حذاء رياضي أطفال، بنطلون جينز..."
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs focus:outline-none focus:border-slate-900"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">القسم</label>
                  <select
                    value={category}
                    onChange={(e) => handleCategoryChange(e.target.value)}
                    className="w-full px-2.5 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs focus:outline-none focus:border-slate-900"
                  >
                    {Array.from(
                      new Set([
                        ...storeCategories.map((c) => c.name),
                        ...(category ? [category] : []),
                      ])
                    ).map((catName) => (
                      <option key={catName} value={catName}>
                        {catName}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">التصنيف الفرعي</label>
                  <select
                    value={subType}
                    onChange={(e) => handleSubTypeChange(e.target.value)}
                    className="w-full px-2.5 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs focus:outline-none focus:border-slate-900"
                  >
                    {Array.from(
                      new Set([
                        ...(categorySubtypesMap[category] || ['عام']),
                        ...(subType ? [subType] : []),
                      ])
                    ).map((st) => (
                      <option key={st} value={st}>
                        {st}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    التكلفة ({settings.currency})
                  </label>
                  <input
                    type="number"
                    min={0}
                    step="0.01"
                    required
                    value={cost}
                    onChange={(e) => setCost(Number(e.target.value))}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-mono tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    السعر الافتراضي ({settings.currency})
                  </label>
                  <input
                    type="number"
                    min={0.01}
                    step="0.01"
                    required
                    value={price}
                    onChange={(e) => setPrice(Number(e.target.value))}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-mono tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">الشارة / العرض</label>
                  <div className="flex gap-1.5">
                    <select
                      value={badge}
                      onChange={(e) => setBadge(e.target.value as 'عادي' | 'جديد' | 'عرض')}
                      className="flex-1 px-2 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs"
                    >
                      <option value="عادي">عادي</option>
                      <option value="جديد">جديد</option>
                      <option value="عرض">عرض %</option>
                    </select>
                    {badge === 'عرض' && (
                      <input
                        type="number"
                        min={1}
                        max={95}
                        value={discountPercent}
                        onChange={(e) => setDiscountPercent(Number(e.target.value))}
                        title="نسبة الخصم العامة %"
                        className="w-14 px-2 py-2 bg-rose-50 border border-rose-200 rounded-lg text-xs font-mono font-bold text-rose-700 text-center"
                      />
                    )}
                  </div>
                </div>
              </div>

              {/* Additional Product Details Box */}
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                <label className="text-xs font-extrabold text-slate-900 flex items-center gap-1.5">
                  <FileText className="w-4 h-4 text-rose-700" />
                  تفاصيل المنتج الإضافية (تظهر عند الضغط على أيقونة التفاصيل في المتجر)
                </label>
                <textarea
                  rows={3}
                  maxLength={4000}
                  value={details}
                  onChange={(e) => setDetails(e.target.value)}
                  placeholder="أدخل مواصفات المنتج الإضافية: نوع الخامة والقماش، طريقة الغسيل والعناية، أبعاد القطعة، أو أي ملاحظات تهم المشتري..."
                  className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg text-xs leading-relaxed focus:outline-none focus:border-slate-900"
                />
              </div>

              {!editingId && branches.length > 0 && (
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <label className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                    <Building2 className="w-4 h-4 text-rose-700" />
                    الفرع المستلم للكميات الافتتاحية:
                  </label>
                  <select
                    value={targetBranchId}
                    onChange={(e) => setTargetBranchId(e.target.value)}
                    className="px-3 py-1.5 bg-white border border-slate-200 rounded-lg text-xs font-bold text-slate-900 sm:min-w-[240px]"
                  >
                    {branches.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name} ({b.code})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {/* Dynamic Sizes & Colors Selector + Variants Matrix */}
              <div className="p-4 rounded-xl border border-rose-200 bg-rose-50/30 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-rose-200/70 pb-2.5">
                  <div>
                    <h4 className="text-xs font-extrabold text-slate-900 flex items-center gap-1.5">
                      <Ruler className="w-4 h-4 text-rose-700" />
                      اختيار المقاسات والألوان وتحديد السعر والخصم لكل فئة
                    </h4>
                    <p className="text-[11px] text-slate-500">
                      اختر مجموعة المقاسات المناسبة (ملابس / بنطلون / أحذية أطفال 24-36 / أحذية نساء 37-40 / أحذية رجال 40-44)، ثم اختر الألوان وولّد جدول الأسعار والكميات
                    </p>
                  </div>
                  <span className="px-2.5 py-1 rounded-lg bg-white border border-rose-200 text-xs font-bold text-rose-800 tabular-nums">
                    إجمالي المخزون: {variants.length > 0 ? computedVariantsTotalStock : stock} قطعة
                  </span>
                </div>

                {/* Step A: Size Group + Sizes Picker */}
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                  <div className="bg-white p-3.5 rounded-xl border border-slate-200 space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <label className="text-xs font-extrabold text-slate-900">
                        1. قائمة المقاسات المناسبة للمنتج
                      </label>
                      <select
                        value={activeSizeGroup?.id || ''}
                        onChange={(e) => setActiveSizeGroupId(Number(e.target.value))}
                        className="px-2.5 py-1 bg-slate-50 border border-slate-200 rounded-lg text-[11px] font-bold text-slate-800"
                      >
                        {sizeGroups.map((g) => (
                          <option key={g.id} value={g.id}>
                            {g.name}
                          </option>
                        ))}
                      </select>
                    </div>

                    {activeSizeGroup && (
                      <div className="space-y-2">
                        <div className="flex items-center justify-between text-[11px] text-slate-500">
                          <span>اضغط لتحديد المقاسات المتوفرة لهذا المنتج:</span>
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() =>
                                setSelectedSizes((prev) =>
                                  Array.from(new Set([...prev, ...activeSizeGroup.sizes]))
                                )
                              }
                              className="text-rose-700 font-bold hover:underline cursor-pointer"
                            >
                              تحديد كل المجموعة
                            </button>
                            <span>·</span>
                            <button
                              type="button"
                              onClick={() => setSelectedSizes([])}
                              className="text-slate-500 hover:text-slate-900 cursor-pointer"
                            >
                              مسح
                            </button>
                          </div>
                        </div>

                        <div className="flex flex-wrap gap-1.5">
                          {activeSizeGroup.sizes.map((sz) => {
                            const active = selectedSizes.includes(sz);
                            return (
                              <button
                                key={sz}
                                type="button"
                                onClick={() => toggleSizeSelection(sz)}
                                className={`px-2.5 py-1 rounded-md text-xs font-mono font-bold border transition cursor-pointer ${
                                  active
                                    ? 'bg-slate-900 text-white border-slate-900'
                                    : 'bg-slate-50 text-slate-700 border-slate-200 hover:border-slate-400'
                                }`}
                              >
                                {sz}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    {/* Custom ad-hoc size input */}
                    <div className="flex items-center gap-1.5 pt-1 border-t border-slate-100">
                      <input
                        type="text"
                        value={customSizeInput}
                        onChange={(e) => setCustomSizeInput(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            handleAddCustomSize();
                          }
                        }}
                        placeholder="أو أضف مقاساً مخصصاً (مثلاً 45 أو 3XL)..."
                        className="flex-1 px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-[11px]"
                      />
                      <button
                        type="button"
                        onClick={handleAddCustomSize}
                        className="px-2.5 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-100 text-[11px] font-bold text-slate-700 cursor-pointer"
                      >
                        + مقاس
                      </button>
                    </div>

                    {selectedSizes.length > 0 && (
                      <p className="text-[11px] text-emerald-700 font-semibold">
                        المقاسات المختارة ({selectedSizes.length}): {selectedSizes.join('، ')}
                      </p>
                    )}
                  </div>

                  {/* Step B: Colors Picker from Master Colors List */}
                  <div className="bg-white p-3.5 rounded-xl border border-slate-200 space-y-2.5">
                    <div className="flex items-center justify-between">
                      <label className="text-xs font-extrabold text-slate-900 flex items-center gap-1.5">
                        <Palette className="w-3.5 h-3.5 text-rose-700" />
                        2. قائمة ألوان المنتج
                      </label>
                      <span className="text-[11px] text-slate-500">
                        المحدد: {selectedColorNames.length}
                      </span>
                    </div>

                    <div className="flex flex-wrap gap-1.5 max-h-32 overflow-y-auto">
                      {productColors.map((col) => {
                        const active = selectedColorNames.includes(col.name);
                        return (
                          <button
                            key={col.id}
                            type="button"
                            onClick={() => toggleColorSelection(col.name)}
                            className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border inline-flex items-center gap-1.5 transition cursor-pointer ${
                              active
                                ? 'bg-slate-900 text-white border-slate-900'
                                : 'bg-slate-50 text-slate-700 border-slate-200 hover:border-slate-400'
                            }`}
                          >
                            <span
                              className="w-3 h-3 rounded-full border border-slate-300 shrink-0"
                              style={{ backgroundColor: col.hexCode }}
                            />
                            {col.name}
                            {active && <Check className="w-3 h-3 text-emerald-400" />}
                          </button>
                        );
                      })}
                    </div>

                    {/* Quick inline add color to master list */}
                    <div className="flex items-center gap-1.5 pt-1 border-t border-slate-100">
                      <input
                        type="color"
                        value={quickColorHex}
                        onChange={(e) => setQuickColorHex(e.target.value)}
                        className="w-7 h-7 p-0.5 rounded border border-slate-200 bg-white cursor-pointer shrink-0"
                        title="اختر درجة اللون"
                      />
                      <input
                        type="text"
                        value={quickColorName}
                        onChange={(e) => setQuickColorName(e.target.value)}
                        placeholder="إضافة لون جديد للقائمة..."
                        className="flex-1 px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-[11px]"
                      />
                      <button
                        type="button"
                        disabled={addingQuickColor || !quickColorName.trim()}
                        onClick={handleQuickAddColorToMaster}
                        className="px-2.5 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-100 disabled:opacity-50 text-[11px] font-bold text-slate-700 cursor-pointer"
                      >
                        + حفظ لون
                      </button>
                    </div>
                  </div>
                </div>

                {/* Generate Matrix Button */}
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={handleGenerateVariantMatrix}
                    className="px-4 py-2 rounded-lg bg-slate-900 hover:bg-rose-700 text-white text-xs font-bold transition inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    توليد / تحديث جدول الخيارات ({selectedSizes.length} مقاس ×{' '}
                    {selectedColorNames.length} لون)
                  </button>
                  <span className="text-[11px] text-slate-500">
                    يمكنك رفع أو خفض السعر أو عمل خصم لمقاس أو لون معين من الجدول أدناه
                  </span>
                </div>

                {/* Bulk Price Adjustment & Discount by Category/Size/Color */}
                {variants.length > 0 && (
                  <div className="p-3 rounded-xl bg-white border border-slate-200 space-y-2">
                    <p className="text-[11px] font-extrabold text-slate-800 flex items-center gap-1.5">
                      <Tag className="w-3.5 h-3.5 text-rose-700" />
                      تعديل السعر أو عمل حسم سريع على فئة محددة (مثلاً مقاس معين أو لون معين):
                    </p>
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <select
                        value={bulkScope}
                        onChange={(e) => {
                          const next = e.target.value as 'all' | 'size' | 'color';
                          setBulkScope(next);
                          if (next === 'size') setBulkScopeValue(variantSizesInModal[0] || '');
                          else if (next === 'color') setBulkScopeValue(variantColorsInModal[0] || '');
                          else setBulkScopeValue('');
                        }}
                        className="px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs font-bold"
                      >
                        <option value="all">كل الخيارات ({variants.length})</option>
                        <option value="size">حسب مقاس محدد</option>
                        <option value="color">حسب لون محدد</option>
                      </select>

                      {bulkScope === 'size' && (
                        <select
                          value={bulkScopeValue}
                          onChange={(e) => setBulkScopeValue(e.target.value)}
                          className="px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs font-mono font-bold"
                        >
                          {variantSizesInModal.map((sz) => (
                            <option key={sz} value={sz}>
                              مقاس {sz}
                            </option>
                          ))}
                        </select>
                      )}

                      {bulkScope === 'color' && (
                        <select
                          value={bulkScopeValue}
                          onChange={(e) => setBulkScopeValue(e.target.value)}
                          className="px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs font-bold"
                        >
                          {variantColorsInModal.map((c) => (
                            <option key={c} value={c}>
                              لون {c}
                            </option>
                          ))}
                        </select>
                      )}

                      <select
                        value={bulkAction}
                        onChange={(e) =>
                          setBulkAction(
                            e.target.value as
                              | 'set_price'
                              | 'add_price'
                              | 'sub_price'
                              | 'set_discount'
                              | 'set_stock'
                          )
                        }
                        className="px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs font-bold"
                      >
                        <option value="set_discount">تطبيق خصم (%)</option>
                        <option value="add_price">رفع السعر (+ {settings.currency})</option>
                        <option value="sub_price">خفض السعر (- {settings.currency})</option>
                        <option value="set_price">تعيين سعر موحد ({settings.currency})</option>
                        <option value="set_stock">تعيين كمية المخزون</option>
                      </select>

                      <input
                        type="number"
                        step="0.5"
                        value={bulkAmount}
                        onChange={(e) => setBulkAmount(Number(e.target.value))}
                        className="w-20 px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs font-mono font-bold text-center"
                      />

                      <button
                        type="button"
                        onClick={handleApplyBulkToVariants}
                        className="px-3.5 py-1.5 rounded-lg bg-rose-700 hover:bg-rose-800 text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Percent className="w-3.5 h-3.5" />
                        تطبيق
                      </button>
                    </div>
                  </div>
                )}

                {/* Per-Variant Editable Table */}
                {variants.length > 0 && (
                  <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
                    <div className="max-h-60 overflow-y-auto">
                      <table className="w-full text-right border-collapse text-xs">
                        <thead className="bg-slate-50 border-b border-slate-200 text-[11px] text-slate-600 sticky top-0">
                          <tr>
                            <th className="py-2 px-3">المقاس</th>
                            <th className="py-2 px-3">اللون</th>
                            <th className="py-2 px-3">السعر ({settings.currency})</th>
                            <th className="py-2 px-3">خصم خاص %</th>
                            <th className="py-2 px-3">السعر الصافي</th>
                            <th className="py-2 px-3">المخزون</th>
                            <th className="py-2 px-2 text-center">حذف</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {variants.map((v, idx) => {
                            const net = getVariantEffectivePrice(v, { badge, discountPercent });
                            return (
                              <tr key={`${v.size}-${v.color}-${idx}`} className="hover:bg-slate-50">
                                <td className="py-2 px-3 font-mono font-bold text-slate-900">
                                  {v.size}
                                </td>
                                <td className="py-2 px-3">
                                  <span className="inline-flex items-center gap-1.5 font-semibold text-slate-800">
                                    <span
                                      className="w-3 h-3 rounded-full border border-slate-300 shrink-0"
                                      style={{ backgroundColor: v.colorHex }}
                                    />
                                    {v.color}
                                  </span>
                                </td>
                                <td className="py-1.5 px-3">
                                  <input
                                    type="number"
                                    min={0.01}
                                    step="0.01"
                                    value={v.price}
                                    onChange={(e) => {
                                      const val = Math.max(0.01, Number(e.target.value) || 0.01);
                                      setVariants((prev) =>
                                        prev.map((row, i) => (i === idx ? { ...row, price: val } : row))
                                      );
                                    }}
                                    className="w-20 px-2 py-1 bg-slate-50 border border-slate-200 rounded font-mono text-xs font-bold"
                                  />
                                </td>
                                <td className="py-1.5 px-3">
                                  <input
                                    type="number"
                                    min={0}
                                    max={95}
                                    value={v.discountPercent}
                                    onChange={(e) => {
                                      const val = Math.min(95, Math.max(0, Number(e.target.value) || 0));
                                      setVariants((prev) =>
                                        prev.map((row, i) =>
                                          i === idx ? { ...row, discountPercent: val } : row
                                        )
                                      );
                                    }}
                                    className="w-16 px-2 py-1 bg-slate-50 border border-slate-200 rounded font-mono text-xs font-bold text-rose-700"
                                  />
                                </td>
                                <td className="py-2 px-3 font-mono font-extrabold text-emerald-700">
                                  {net.toFixed(2)}
                                </td>
                                <td className="py-1.5 px-3">
                                  <input
                                    type="number"
                                    min={0}
                                    value={v.stock}
                                    onChange={(e) => {
                                      const val = Math.max(0, Math.floor(Number(e.target.value) || 0));
                                      setVariants((prev) =>
                                        prev.map((row, i) => (i === idx ? { ...row, stock: val } : row))
                                      );
                                    }}
                                    className="w-16 px-2 py-1 bg-slate-50 border border-slate-200 rounded font-mono text-xs font-bold"
                                  />
                                </td>
                                <td className="py-2 px-2 text-center">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setVariants((prev) => prev.filter((_, i) => i !== idx))
                                    }
                                    className="p-1 text-slate-400 hover:text-rose-700 cursor-pointer"
                                    title="حذف الخيار"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}
              </div>

              <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer pt-1">
                <input
                  type="checkbox"
                  checked={syncAccounting}
                  onChange={(e) => setSyncAccounting(e.target.checked)}
                  className="w-4 h-4 accent-rose-700 rounded"
                />
                ترحيل قيمة التوريد تلقائياً إلى السجل المحاسبي كمصروف صادر
              </label>

              <div className="pt-3 border-t border-slate-200 flex gap-2.5">
                <button
                  type="submit"
                  disabled={saving || uploadingImage}
                  className="flex-1 py-2.5 px-4 rounded-lg bg-rose-700 hover:bg-rose-800 disabled:opacity-60 text-white text-xs font-bold transition cursor-pointer"
                >
                  {saving ? 'جارٍ الحفظ...' : 'حفظ المنتج وكافة الخيارات'}
                </button>
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2.5 rounded-lg border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-bold cursor-pointer"
                >
                  إلغاء
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Printable Barcode Label Modal */}
      {barcodeLabelProduct && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-sm w-full border border-slate-200 shadow-2xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between no-print">
              <h3 className="font-bold text-slate-900 text-sm">ملصق باركود المنتج</h3>
              <button
                type="button"
                onClick={() => setBarcodeLabelProduct(null)}
                className="p-1 text-slate-400 hover:text-slate-900 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div id="printable-barcode" className="p-6 text-center space-y-3 bg-white">
              <p className="text-xs font-extrabold text-slate-900">{settings.storeName}</p>
              <p className="text-xs font-bold text-slate-700">{barcodeLabelProduct.name}</p>
              <p className="text-[11px] text-slate-500">
                {barcodeLabelProduct.size} · {barcodeLabelProduct.color}
              </p>
              <div className="py-2 flex justify-center">
                <svg
                  width="220"
                  height="54"
                  viewBox="0 0 220 54"
                  aria-label={barcodeLabelProduct.barcode}
                >
                  {barcodeLabelProduct.barcode.split('').map((ch, idx) => {
                    const n = ch.charCodeAt(0);
                    const x = 10 + idx * 15;
                    return (
                      <g key={idx}>
                        <rect x={x} y={4} width={(n % 3) + 2} height={46} fill="#0F172A" />
                        <rect x={x + 6} y={4} width={((n + 1) % 2) + 1} height={46} fill="#0F172A" />
                        <rect x={x + 11} y={4} width={2} height={46} fill="#0F172A" />
                      </g>
                    );
                  })}
                </svg>
              </div>
              <p className="font-mono text-sm font-bold tracking-widest text-slate-950">
                {barcodeLabelProduct.barcode}
              </p>
              <p className="font-mono tabular-nums text-base font-extrabold text-rose-700">
                {getEffectivePrice(barcodeLabelProduct).toFixed(2)} {settings.currency}
              </p>
            </div>
            <div className="p-4 bg-slate-50 border-t border-slate-200 flex gap-2.5 no-print">
              <button
                type="button"
                onClick={() => window.print()}
                className="flex-1 py-2.5 rounded-lg bg-slate-900 text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Printer className="w-4 h-4" />
                طباعة الملصق
              </button>
              <button
                type="button"
                onClick={() => setBarcodeLabelProduct(null)}
                className="px-4 py-2.5 rounded-lg border border-slate-200 bg-white text-slate-700 text-xs font-bold cursor-pointer"
              >
                إغلاق
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
