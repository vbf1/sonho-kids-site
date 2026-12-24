import React, { useEffect, useRef, useState } from 'react';
import { adminApi, fileToPayload, mediaUrl } from './adminApi';
import { ExternalLink, Upload, ImagePlus, Trash2, Save, LogOut, LoaderCircle, CheckCircle2, AlertCircle, Images, Settings2, X, ShieldAlert, RotateCw, SlidersHorizontal, ChevronDown, Check } from 'lucide-react';
import './admin.css';

const OWNER = 'victor.vbf99@gmail.com';
const categories = [['eventos', 'Fotos de eventos'], ['hero', 'Foto principal da primeira seção']];
const defaultCatalogItems = [{"id":"cama-elastica","name":"Cama elástica","detail":"Pulos, energia e muita diversão para a criançada.","kind":"BRINQUEDO","emoji":"🤸","color":"pink","visualLabel":"ENERGIA E MOVIMENTO","active":true},{"id":"piscina-bolinhas","name":"Piscina de bolinhas","detail":"Um espaço colorido para brincar e se divertir.","kind":"BRINQUEDO","emoji":"🟡","color":"blue","visualLabel":"UM MAR DE CORES","active":true},{"id":"maquina-pipoca","name":"Máquina de pipoca","detail":"O cheirinho e o sabor que combinam com festa.","kind":"MÁQUINA","emoji":"🍿","color":"yellow","visualLabel":"SABOR DE FESTA","active":true},{"id":"algodao-doce","name":"Máquina de algodão-doce","detail":"Um toque doce e especial para seu evento.","kind":"MÁQUINA","emoji":"🍭","color":"purple","visualLabel":"UM TOQUE DE DOÇURA","active":true}];
const textFieldGroups = [
  { id: 'hero', title: '1. Primeira seção — apresentação', fields: [
    ["hero_eyebrow","Chamada pequena da primeira seção"],
    ["hero_title","Título principal"],
    ["hero_description","Descrição principal"],
    ["hero_button","Texto do botão principal"]
  ]},
  { id: 'about', title: '2. Sobre a Sonho Kids', fields: [
    ["about_eyebrow","Chamada da seção sobre"],
    ["about_title","Título da seção sobre"],
    ["about_description","Texto sobre a empresa"]
  ]},
  { id: 'contact', title: '3. Contato', fields: [
    ["contact_eyebrow","Chamada da seção de contato"],
    ["contact_title","Título da seção de contato"],
    ["contact_description","Texto da seção de contato"],
    ["whatsapp_phone","WhatsApp (somente números, com DDI e DDD)"],
    ["whatsapp_message","Mensagem inicial do WhatsApp"],
    ["instagram_url","Link do Instagram"]
  ]},
  { id: 'footer', title: '4. Rodapé', fields: [
    ["footer_text","Texto do rodapé"]
  ]}
];
const defaultSettings = {
  "whatsapp_phone": "5531999857343",
  "whatsapp_message": "Olá! Tenho interesse nos produtos da Sonho Kids Brinquedos. Gostaria de receber informações e fazer um orçamento para meu evento.",
  "instagram_url": "https://www.instagram.com/sonhokidsbrinquedos/",
  "hero_eyebrow": "ALEGRIA QUE VIRA MEMÓRIA",
  "hero_title": "Uma festa cheia de cor, sorrisos e diversão!",
  "hero_description": "Brinquedos e máquinas para deixar sua comemoração ainda mais especial. A Sonho Kids leva a diversão até você!",
  "hero_button": "Conheça as opções",
  "about_eyebrow": "SOBRE A SONHO KIDS",
  "about_title": "Mais do que alugar brinquedos, queremos fazer parte da sua alegria.",
  "about_description": "Acreditamos que as melhores lembranças nascem de momentos simples: brincar, sorrir e estar junto. Por isso, cuidamos de cada detalhe para sua comemoração ter aquele gostinho especial.",
  "contact_eyebrow": "VAMOS FAZER SUA FESTA ACONTECER?",
  "contact_title": "O próximo sorriso pode ser da sua festa!",
  "contact_description": "Conheça nossos produtos e acompanhe as novidades da Sonho Kids.",
  "footer_text": "Levando diversão e criando memórias felizes. 💛",
  "catalog_display_mode": "inline",
  "toy_1_name": "Cama elástica",
  "toy_1_detail": "Pulos, energia e muita diversão para a criançada.",
  "toy_2_name": "Piscina de bolinhas",
  "toy_2_detail": "Um espaço colorido para brincar e se divertir.",
  "toy_3_name": "Máquina de pipoca",
  "toy_3_detail": "O cheirinho e o sabor que combinam com festa.",
  "toy_4_name": "Máquina de algodão-doce",
  "toy_4_detail": "Um toque doce e especial para seu evento."
};
const labelFor = (key) => categories.find(([value]) => value === key)?.[1] || key;

const prepareImageForUpload = async (file) => {
  // GIFs and SVGs stay untouched to preserve animation and vector quality.
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) return file;

  try {
    const bitmap = await createImageBitmap(file);
    const maxWidth = 1600;
    const maxHeight = 1200;
    const scale = Math.min(1, maxWidth / bitmap.width, maxHeight / bitmap.height);
    const width = Math.max(1, Math.round(bitmap.width * scale));
    const height = Math.max(1, Math.round(bitmap.height * scale));
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext('2d');
    if (!context) {
      bitmap.close?.();
      return file;
    }
    context.drawImage(bitmap, 0, 0, width, height);
    bitmap.close?.();

    const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/webp', 0.86));
    if (!blob) return file;
    const baseName = file.name.replace(/\.[^.]+$/, '') || 'foto';
    return new File([blob], baseName + '.webp', {
      type: 'image/webp',
      lastModified: Date.now()
    });
  } catch (error) {
    console.warn('Não foi possível otimizar esta imagem; o arquivo original será enviado.', error);
    return file;
  }
};


const createEditedImageFile = async (file, settings) => {
  const bitmap = await createImageBitmap(file);
  const sideways = Math.abs(settings.rotation % 180) === 90;
  const rotatedWidth = sideways ? bitmap.height : bitmap.width;
  const rotatedHeight = sideways ? bitmap.width : bitmap.height;
  const rotated = document.createElement('canvas');
  rotated.width = rotatedWidth; rotated.height = rotatedHeight;
  const rotatedContext = rotated.getContext('2d');
  if (!rotatedContext) throw new Error('Não foi possível preparar a edição da imagem.');
  rotatedContext.translate(rotatedWidth / 2, rotatedHeight / 2);
  rotatedContext.rotate(settings.rotation * Math.PI / 180);
  rotatedContext.drawImage(bitmap, -bitmap.width / 2, -bitmap.height / 2);
  bitmap.close?.();
  let baseWidth = rotatedWidth, baseHeight = rotatedHeight;
  if (settings.ratio !== 'original') {
    const [ratioW, ratioH] = settings.ratio.split(':').map(Number);
    const target = ratioW / ratioH;
    if (rotatedWidth / rotatedHeight > target) baseWidth = rotatedHeight * target;
    else baseHeight = rotatedWidth / target;
  }
  const selection = settings.cropRect || { x: 0, y: 0, w: 100, h: 100 };
  const sourceX = rotatedWidth * Math.max(0, Math.min(100, selection.x)) / 100;
  const sourceY = rotatedHeight * Math.max(0, Math.min(100, selection.y)) / 100;
  const cropWidth = rotatedWidth * Math.max(1, Math.min(100, selection.w)) / 100;
  const cropHeight = rotatedHeight * Math.max(1, Math.min(100, selection.h)) / 100;
  const output = document.createElement('canvas');
  output.width = Math.max(1, Math.round(cropWidth)); output.height = Math.max(1, Math.round(cropHeight));
  const context = output.getContext('2d');
  if (!context) throw new Error('Não foi possível finalizar a edição.');
  context.filter = 'brightness(' + settings.brightness + '%) contrast(' + settings.contrast + '%) saturate(' + settings.saturation + '%)';
  context.drawImage(rotated, sourceX, sourceY, cropWidth, cropHeight, 0, 0, output.width, output.height);
  const blob = await new Promise((resolve) => output.toBlob(resolve, 'image/webp', 0.9));
  if (!blob) throw new Error('Não foi possível gerar a imagem editada.');
  const baseName = file.name.replace(/\.[^.]+$/, '') || 'foto';
  return new File([blob], baseName + '.webp', { type: 'image/webp', lastModified: Date.now() });
};


function AdminSelect({ value, options, onChange, title, description = 'Escolha uma das opções disponíveis.', ariaLabel }) {
  const [open, setOpen] = useState(false);
  const triggerRef = useRef(null);
  const modalRef = useRef(null);
  const selected = options.find((option) => option.value === value);

  useEffect(() => {
    if (!open) return;
    const trigger = triggerRef.current;
    const modal = modalRef.current;
    const closeButton = modal?.querySelector('.admin-custom-select-close');
    closeButton?.focus();

    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        setOpen(false);
        return;
      }
      if (event.key !== 'Tab' || !modal) return;
      const focusable = Array.from(modal.querySelectorAll(
        'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
      ));
      if (!focusable.length) {
        event.preventDefault();
        return;
      }
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && (document.activeElement === first || !modal.contains(document.activeElement))) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && (document.activeElement === last || !modal.contains(document.activeElement))) {
        event.preventDefault();
        first.focus();
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      if (trigger?.isConnected) trigger.focus();
    };
  }, [open]);

  return <div className="admin-custom-select">
    <button ref={triggerRef} type="button" className="admin-custom-select-trigger" aria-label={ariaLabel || title} aria-haspopup="dialog" aria-expanded={open} onClick={() => setOpen(true)}>
      <span><small>SELECIONADO</small><strong>{selected?.label || 'Selecione uma opção'}</strong></span><ChevronDown size={18}/>
    </button>
    {open && <div className="admin-custom-select-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setOpen(false); }}>
      <section ref={modalRef} className="admin-custom-select-modal" role="dialog" aria-modal="true" aria-label={title}>
        <header className="admin-custom-select-header">
          <div className="admin-custom-select-icon"><Settings2 size={21}/></div>
          <button type="button" className="admin-custom-select-close" onClick={() => setOpen(false)} aria-label="Fechar"><X size={19}/></button>
          <span>CONFIGURAÇÃO DO PAINEL</span><h2>{title}</h2><p>{description}</p>
        </header>
        <div className="admin-custom-select-options">
          {options.map((option) => <button type="button" key={option.value} className={'admin-custom-select-option' + (value === option.value ? ' is-selected' : '')} onClick={() => { onChange(option.value); setOpen(false); }}>
            <span className="admin-custom-select-option-copy"><strong>{option.label}</strong>{option.description && <small>{option.description}</small>}</span>
            <span className="admin-custom-select-check">{value === option.value ? <Check size={16}/> : null}</span>
          </button>)}
        </div>
        <footer className="admin-custom-select-footer"><button type="button" onClick={() => setOpen(false)}>Cancelar</button></footer>
      </section>
    </div>}
  </div>;
}

export default function Admin() {
  const [session, setSession] = useState(null);
  const [checking, setChecking] = useState(true);
  const [email, setEmail] = useState(OWNER);
  const [password, setPassword] = useState('');
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [editingImage, setEditingImage] = useState(null);
  const [editSettings, setEditSettings] = useState({ rotation: 0, brightness: 100, contrast: 100, saturation: 100, ratio: '1:1' });
  const [previewSize, setPreviewSize] = useState(null);
  const [cropRect, setCropRect] = useState({ x: 25, y: 0, w: 50, h: 100 });
  const cropGesture = useRef(null);
  const [images, setImages] = useState([]);
  const [category, setCategory] = useState('cama-elastica');
  const [categoryPickerOpen, setCategoryPickerOpen] = useState(false);
  const [logoPath, setLogoPath] = useState('');
  const [logoFile, setLogoFile] = useState(null);
  const [logoPreview, setLogoPreview] = useState('');
  const [heroFile, setHeroFile] = useState(null);
  const [heroPreview, setHeroPreview] = useState('');
  const [selectedFiles, setSelectedFiles] = useState([]);
  const galleryInputRef = useRef(null);
  const [siteSettings, setSiteSettings] = useState(defaultSettings);
  const [catalogItems, setCatalogItems] = useState(defaultCatalogItems);
  const [newItemName, setNewItemName] = useState('');
  const [newItemKind, setNewItemKind] = useState('BRINQUEDO');
  const categoryOptions = [...catalogItems.map((item) => [item.id, item.name]), ...categories];
  const categoryLabel = (value) => categoryOptions.find(([key]) => key === value)?.[1] || 'Categoria não identificada';
  const groupedImages = categoryOptions.map(([key, label]) => ({ key, label, items: images.filter((image) => image.category === key) })).filter((group) => group.items.length);

  useEffect(() => {
    const savedToken = sessionStorage.getItem('sonho-kids-admin-token');
    if (savedToken) setSession(savedToken);
    setChecking(false);
  }, []);

  const loadContent = async () => {
    const data = await adminApi('get-content', {}, session);
    const settingMap = data.settings || {};
    setImages(data.images || []);
    setLogoPath(settingMap.logo_path || '');
    setLogoPreview(settingMap.logo_path ? mediaUrl(settingMap.logo_path) : '');
    setSiteSettings({ ...defaultSettings, ...settingMap });
    try {
      const savedCatalog = settingMap.catalog_items ? JSON.parse(settingMap.catalog_items) : null;
      setCatalogItems(Array.isArray(savedCatalog) ? savedCatalog : defaultCatalogItems);
    } catch { setCatalogItems(defaultCatalogItems); }
  };  const authenticate = async (event) => {
    event.preventDefault(); setBusy(true); setError(''); setNotice('');
    if (email.trim().toLowerCase() !== OWNER) {
      setError('Este painel é restrito ao e-mail autorizado.'); setBusy(false); return;
    }
    try {
      const result = await adminApi('login', { password });
      sessionStorage.setItem('sonho-kids-admin-token', result.token);
      setSession(result.token);
      setPassword('');
    } catch (e) { setError(e.message || 'Não foi possível autenticar.'); }
    finally { setBusy(false); }
  };  const applyImageEditing = async () => {
    if (!editingImage) return;
    setBusy(true); setError('');
    try {
      const editedFile = await createEditedImageFile(editingImage.file, { ...editSettings, cropRect });
      const preview = URL.createObjectURL(editedFile);
      if (editingImage.target === 'hero') {
        setHeroFile(editedFile); setHeroPreview(preview);
        closeImageEditor();
        setNotice('Edição aplicada. A foto editada será enviada quando você publicar as imagens.');
      } else if (editingImage.target === 'existing') {
        const payload = await fileToPayload(editedFile, { id: editingImage.item.id, category: editingImage.item.category, title: editingImage.item.title });
        await adminApi('replace-image', payload, session);
        await loadContent();
        closeImageEditor();
        setNotice('Foto publicada atualizada com sucesso. O deploy automático foi iniciado.');
      } else {
        setSelectedFiles((current) => current.map((file, index) => index === editingImage.index ? editedFile : file));
        closeImageEditor();
        setNotice('Edição aplicada. A foto editada será enviada quando você publicar as imagens.');
      }
    } catch (e) { setError(e.message || 'Não foi possível editar a imagem.'); }
    finally { setBusy(false); }
  };  const uploadLogo = async () => {
    if (!logoFile) return;
    setBusy(true); setError(''); setNotice('');
    try {
      if (!logoFile.type.startsWith('image/') || logoFile.size > 4 * 1024 * 1024) throw new Error('Escolha uma imagem de até 4 MB para a logo.');
      const payload = await fileToPayload(logoFile);
      const result = await adminApi('upload-logo', payload, session);
      setLogoPath(result.path); setLogoPreview(mediaUrl(result.path)); setLogoFile(null);
      setNotice('Logo atualizada! O deploy automático foi iniciado.');
    } catch (e) { setError(e.message); }
    finally { setBusy(false); }
  };  const uploadHeroImage = async () => {
    if (!heroFile) return;
    setBusy(true); setError(''); setNotice('');
    try {
      if (!heroFile.type.startsWith('image/') || heroFile.size > 8 * 1024 * 1024) throw new Error('Escolha uma imagem de até 8 MB.');
      const file = await prepareImageForUpload(heroFile);
      const payload = await fileToPayload(file, { title: 'Imagem principal', sort_order: -1 });
      await adminApi('upload-hero', payload, session);
      setHeroFile(null); setHeroPreview('');
      await loadContent();
      setNotice('Imagem principal atualizada! O deploy automático foi iniciado.');
    } catch (e) { setError(e.message || 'Não foi possível atualizar a imagem principal.'); }
    finally { setBusy(false); }
  };  const uploadImages = async () => {
    if (!selectedFiles.length) return;
    setBusy(true); setError(''); setNotice('');
    try {
      for (const originalFile of selectedFiles) {
        if (!originalFile.type.startsWith('image/') || originalFile.size > 8 * 1024 * 1024) throw new Error(originalFile.name + ': use uma imagem de até 8 MB.');
        const file = await prepareImageForUpload(originalFile);
        const title = originalFile.name.replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' ');
        const payload = await fileToPayload(file, { category, title, sort_order: 0 });
        await adminApi('upload-image', payload, session);
      }
      await loadContent();
      setSelectedFiles([]);
      setNotice('Imagens enviadas! O deploy automático foi iniciado.');
    } catch (e) {
      setError(e.message || 'Não foi possível enviar as imagens. Confira a galeria antes de repetir para evitar duplicatas.');
    } finally { setBusy(false); }
  };  const updateImage = async (item, changes) => {
    setError(''); setNotice('');
    try {
      await adminApi('update-image', { id: item.id, ...changes }, session);
      setImages((current) => current.map((img) => img.id === item.id ? { ...img, ...changes } : img));
      setNotice('Alterações salvas. O deploy automático foi iniciado.');
    } catch (e) { setError(e.message); }
  };  const deleteImage = async (item) => {
    setBusy(true); setError(''); setNotice('');
    try {
      await adminApi('delete-image', { id: item.id }, session);
      setImages((current) => current.filter((img) => img.id !== item.id));
      setNotice('Imagem excluída. O deploy automático foi iniciado.');
      setDeleteTarget(null);
    } catch (e) { setError(e.message || 'Não foi possível excluir a imagem.'); }
    finally { setBusy(false); }
  };  const saveSiteSettings = async (event) => {
    event.preventDefault(); setBusy(true); setError(''); setNotice('');
    try {
      await adminApi('save-settings', { settings: { ...siteSettings, catalog_items: JSON.stringify(catalogItems) } }, session);
      setNotice('Informações do site salvas! O deploy automático foi iniciado.');
    } catch (e) { setError(e.message || 'Não foi possível salvar as informações.'); }
    finally { setBusy(false); }
  };

  const logout = () => {
    sessionStorage.removeItem('sonho-kids-admin-token');
    setSession(null);
  };
