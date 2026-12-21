/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useRef } from 'react';
import supabase from './supabaseClient';
import { Ingredient, TeaspoonConversion, GasConfig, Recipe } from './types';
import {
  initialIngredients,
  initialConversions,
  initialGasConfig,
  initialRecipes,
  getCostPerUnit,
  withDerivedRate,
} from './data';
import { calculateDefaultServingCost, getDefaultServingAmount, getDefaultServingUnit, validateRecipe } from './utils';

// Import subcomponents
import GasCostCalculator from './components/GasCostCalculator';
import ConversionsManager from './components/ConversionsManager';
import IngredientManager from './components/IngredientManager';
import RecipeDetail from './components/RecipeDetail';
import RecipeEditor from './components/RecipeEditor';
import AIRecipeImporter from './components/AIRecipeImporter';
import AIKitchenAssistantModal from './components/AIKitchenAssistantModal';
import Toaster from './components/Toaster';
import { notify } from './services/notify';
import {
  persistCreateIngredient,
  persistUpdateIngredient,
  persistDeleteIngredient,
  persistSaveConversion,
  persistDeleteConversion,
  persistSaveGasConfig,
  persistSaveRecipe,
  persistDeleteRecipe,
} from './services/catalogPersistenceService';
import { broadcastCatalogMutation, subscribeToCatalogMutations } from './services/crossTabSync';

// Lucide Icons
import {
  ChefHat,
  Search,
  Plus,
  Flame,
  Scale,
  Apple,
  TrendingUp,
  Info,
  Calendar,
  Layers,
  UtensilsCrossed,
  Sparkles,
  Download,
} from 'lucide-react';

export default function App() {
  // State initialization loading from Supabase or preseeded values
  const [ingredients, setIngredients] = useState<Ingredient[]>(initialIngredients);
  const [conversions, setConversions] = useState<TeaspoonConversion[]>(initialConversions);
  const [gasConfig, setGasConfig] = useState<GasConfig>(initialGasConfig);
  const lastSavedGas = useRef<GasConfig>(gasConfig);
  const gasSaveSeq = useRef(0);
  const gasSaveInFlight = useRef(0);
  const lastReloadAt = useRef(0);
  const [recipes, setRecipes] = useState<Recipe[]>(initialRecipes);

  const [isDbLoaded, setIsDbLoaded] = useState(false);
  const [dbError, setDbError] = useState<string | null>(null);

  // UI state
  const [selectedRecipeId, setSelectedRecipeId] = useState<string | null>(() => {
    const first = initialRecipes.length > 0 ? initialRecipes[0].id : null;
    return first;
  });
  const [isEditing, setIsEditing] = useState(false);
  const [editingRecipeId, setEditingRecipeId] = useState<string | null>(null); // null means new recipe
  const [isAIImportOpen, setIsAIImportOpen] = useState(false);
  const [recipeServingQuantities, setRecipeServingQuantities] = useState<Record<string, string>>({});

  // Right column active sub-tab (for layout partitioning)
  const [activeTab, setActiveTab] = useState<'ingredients' | 'gas' | 'conversions'>('ingredients');
  // Filters for recipes search list
  const [recipeSearch, setRecipeSearch] = useState('');

  const getRecipeServingQuantity = (recipe: Recipe) => {
    return recipeServingQuantities[recipe.id] ?? recipe.yieldAmount.toString();
  };

  const calculateServingCost = (recipe: Recipe, totalBatchCost: number, servingString: string) => {
    const servingValue = parseFloat(servingString);
    if (isNaN(servingValue) || servingValue <= 0 || recipe.yieldAmount <= 0) {
      return 0;
    }
    if (recipe.yieldType === 'weight') {
      return (totalBatchCost / recipe.yieldAmount) * servingValue;
    }
    return (totalBatchCost / recipe.yieldAmount) * servingValue;
  };

  const dishServingCosts = React.useMemo(
    () => recipes.map(recipe => calculateDefaultServingCost(recipe, ingredients, conversions, gasConfig)),
    [recipes, ingredients, conversions, gasConfig]
  );

  const recipeValidationMap = React.useMemo(() => {
    const map: Record<string, boolean> = {};
    recipes.forEach(r => {
      map[r.id] = validateRecipe(r, ingredients, conversions).isComplete;
    });
    return map;
  }, [recipes, ingredients, conversions]);

  const escapeCsvCell = (value: string | number) => {
    const raw = String(value);
    return /[",\n]/.test(raw) ? `"${raw.replace(/"/g, '""')}"` : raw;
  };

  const handleExportDishCosts = () => {
    const header = ['Dish Name', 'Default Serve', 'Serve Unit', 'Cost Price'];
    const rows = dishServingCosts.map(cost => [
      cost.dishName,
      cost.defaultServingAmount,
      cost.defaultServingUnit,
      cost.costPrice.toFixed(2),
    ]);
    const csv = [header, ...rows].map(row => row.map(escapeCsvCell).join(',')).join('\n');
    const bom = '\uFEFF';
    const blob = new Blob([bom + csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const downloadAnchor = document.createElement('a');
    downloadAnchor.href = url;
    downloadAnchor.download = 'dishes-serve-cost-price.csv';
    document.body.appendChild(downloadAnchor);
    downloadAnchor.click();
    downloadAnchor.remove();
    URL.revokeObjectURL(url);
  };

  const reloadCatalogFromDatabase = React.useCallback(async () => {
    lastReloadAt.current = Date.now();
    try {
      const [{ data: ingredientsData, error: ingErr }, { data: conversionsData, error: convErr }, { data: gasData, error: gasErr }, { data: recipesData, error: recipesErr }] = await Promise.all([
        supabase.from('ingredients').select('*'),
        supabase.from('conversions').select('*'),
        supabase.from('gas_config').select('*').limit(1),
        supabase.from('recipes').select('*'),
      ]);

      if (ingErr || convErr || gasErr || recipesErr) {
        throw ingErr || convErr || gasErr || recipesErr;
      }

      if (ingredientsData && ingredientsData.length > 0) setIngredients((ingredientsData as Ingredient[]).map(withDerivedRate));
      if (conversionsData && conversionsData.length > 0) setConversions(conversionsData as TeaspoonConversion[]);
      if (gasData && gasData.length > 0 && gasSaveInFlight.current === 0) {
        const loadedGas = gasData[0] as GasConfig & { id: string };
        setGasConfig(loadedGas);
        lastSavedGas.current = loadedGas;
      }
      if (recipesData && recipesData.length > 0) setRecipes(recipesData as Recipe[]);
      setIsDbLoaded(true);
    } catch (error) {
      console.warn('Cross-tab / background reload warning:', error);
    }
  }, []);

  useEffect(() => {
    const loadFromDatabase = async () => {
      try {
        const [{ data: ingredientsData, error: ingErr }, { data: conversionsData, error: convErr }, { data: gasData, error: gasErr }, { data: recipesData, error: recipesErr }] = await Promise.all([
          supabase.from('ingredients').select('*'),
          supabase.from('conversions').select('*'),
          supabase.from('gas_config').select('*').limit(1),
          supabase.from('recipes').select('*'),
        ]);

        if (ingErr || convErr || gasErr || recipesErr) {
          throw ingErr || convErr || gasErr || recipesErr;
        }

        const loadedIngredients = ingredientsData && ingredientsData.length > 0 ? (ingredientsData as Ingredient[]).map(withDerivedRate) : initialIngredients;
        const loadedConversions = conversionsData && conversionsData.length > 0 ? conversionsData as TeaspoonConversion[] : initialConversions;
        const loadedGasConfig = gasData && gasData.length > 0 ? gasData[0] as GasConfig & { id: string } : initialGasConfig;
        const loadedRecipes = recipesData && recipesData.length > 0 ? recipesData as Recipe[] : initialRecipes;

        setIngredients(loadedIngredients);
        setConversions(loadedConversions);
        setGasConfig(loadedGasConfig);
        lastSavedGas.current = loadedGasConfig;
        setRecipes(loadedRecipes);
        setSelectedRecipeId(prevId => prevId || loadedRecipes[0]?.id || null);
        setIsDbLoaded(true);

        // Seed any missing data in the database so tables are initialized.
        if (!ingredientsData || ingredientsData.length === 0) {
          await supabase.from('ingredients').upsert(initialIngredients);
        }
        if (!conversionsData || conversionsData.length === 0) {
          await supabase.from('conversions').upsert(initialConversions);
        }
        if (!gasData || gasData.length === 0) {
          await supabase.from('gas_config').upsert([{ id: 'singleton', ...initialGasConfig }]);
        }
        if (!recipesData || recipesData.length === 0) {
          await supabase.from('recipes').upsert(initialRecipes);
        }
      } catch (error) {
        console.error('Failed to load app data from Supabase', error);
        setDbError('Unable to load app data from the database. Using local defaults.');
        setIsDbLoaded(true);
      }
    };

    loadFromDatabase();

    // Cross-tab sync listener: when another tab updates data, refresh local state
    const unsubscribe = subscribeToCatalogMutations(() => {
      reloadCatalogFromDatabase();
    });

    // Window focus listener: when switching back to this tab, refresh data
    const handleFocus = () => {
      if (gasSaveInFlight.current > 0) return;
      if (Date.now() - lastReloadAt.current < 3000) return;
      reloadCatalogFromDatabase();
    };
    window.addEventListener('focus', handleFocus);

    return () => {
      unsubscribe();
      window.removeEventListener('focus', handleFocus);
    };
  }, [reloadCatalogFromDatabase]);

  // Derive counts of ingredient usage across all recipes
  const recipesCountMap = React.useMemo(() => {
    const counts: Record<string, number> = {};
    recipes.forEach(r => {
      r.ingredients.forEach(ri => {
        counts[ri.ingredientId] = (counts[ri.ingredientId] || 0) + 1;
      });
    });
    return counts;
  }, [recipes]);

  const reportSaveResult = (what: string, res: { success: boolean; error?: string }): boolean => {
    if (res.success) return true;
    console.error(`Save failed (${what}):`, res.error);
    notify.error(`Could not save ${what}. Your change was undone. Check your connection and try again.`);
    return false;
  };

  // Master Ingredient Operations (Targeted Persistence)
  const handleAddIngredient = async (newIngProps: Omit<Ingredient, 'id' | 'costPerUnit'>) => {
    const costPerUnit = getCostPerUnit(
      newIngProps.purchaseQty,
      newIngProps.purchaseUnit,
      newIngProps.purchaseCost
    );
    const newIng: Ingredient = {
      ...newIngProps,
      id: `ing_${Date.now()}_${Math.random().toString(36).substr(2, 4)}`,
      costPerUnit,
      aliases: Array.isArray((newIngProps as any).aliases) ? (newIngProps as any).aliases : [],
    };
    setIngredients([newIng, ...ingredients]);
    const res = await persistCreateIngredient(newIng, ingredients);
    if (res.ingredients) setIngredients(res.ingredients);
    if (reportSaveResult('the ingredient', res)) broadcastCatalogMutation({ action: 'create_ingredient', id: newIng.id });
  };

  const handleEditIngredient = async (updatedIng: Ingredient) => {
    setIngredients(ingredients.map(i => (i.id === updatedIng.id ? updatedIng : i)));
    const res = await persistUpdateIngredient(updatedIng, ingredients, recipes, conversions, gasConfig);
    if (res.ingredients) setIngredients(res.ingredients);
    if (reportSaveResult('the ingredient', res)) broadcastCatalogMutation({ action: 'update_ingredient', id: updatedIng.id });
  };

  const handleDeleteIngredient = async (id: string) => {
    setIngredients(ingredients.filter(i => i.id !== id));
    const res = await persistDeleteIngredient(id, ingredients);
    if (res.ingredients) setIngredients(res.ingredients);
    if (reportSaveResult('the ingredient', res)) broadcastCatalogMutation({ action: 'delete_ingredient', id });
  };

  const handleBulkImportIngredients = async (importedList: Ingredient[]) => {
    const previous = ingredients;
    const updated = [...ingredients];
    const toUpsert: Ingredient[] = [];
    importedList.forEach(importedItem => {
      const matchIdx = updated.findIndex(
        i => i.name.trim().toLowerCase() === importedItem.name.trim().toLowerCase()
      );
      const costPerUnit = getCostPerUnit(
        importedItem.purchaseQty,
        importedItem.purchaseUnit,
        importedItem.purchaseCost
      );
      const existingAliases = matchIdx !== -1 ? updated[matchIdx].aliases : undefined;
      const safeIng: Ingredient = {
        ...importedItem,
        id: importedItem.id && !importedItem.id.startsWith('temp_') ? importedItem.id : `ing_${Date.now()}_${Math.random().toString(36).substr(2, 4)}`,
        costPerUnit,
        aliases: Array.isArray(importedItem.aliases)
          ? importedItem.aliases
          : Array.isArray(existingAliases)
          ? existingAliases
          : [],
      };

      if (matchIdx !== -1) {
        updated[matchIdx] = safeIng;
      } else {
        updated.push(safeIng);
      }
      toUpsert.push(safeIng);
    });

    setIngredients(updated);
    try {
      const { error } = await supabase.from('ingredients').upsert(toUpsert);
      if (error) throw error;
      broadcastCatalogMutation({ action: 'bulk_import_ingredients', count: toUpsert.length });
    } catch (e: any) {
      setIngredients(previous);
      console.error('Bulk import failed:', e);
      notify.error('Bulk import failed. No ingredients were changed.');
    }
  };

  // Teaspoon Mappings (Targeted Persistence)
  const handleAddConversion = async (newConvProps: Omit<TeaspoonConversion, 'id'>) => {
    const newConv: TeaspoonConversion = {
      ...newConvProps,
      id: `conv_${Date.now()}`,
    };
    setConversions([newConv, ...conversions]);
    const res = await persistSaveConversion(newConv, conversions, recipes, ingredients, gasConfig);
    if (res.conversions) setConversions(res.conversions);
    if (reportSaveResult('the conversion', res)) broadcastCatalogMutation({ action: 'create_conversion', id: newConv.id });
  };

  const handleEditConversion = async (updatedConv: TeaspoonConversion) => {
    setConversions(conversions.map(c => (c.id === updatedConv.id ? updatedConv : c)));
    const res = await persistSaveConversion(updatedConv, conversions, recipes, ingredients, gasConfig);
    if (res.conversions) setConversions(res.conversions);
    if (reportSaveResult('the conversion', res)) broadcastCatalogMutation({ action: 'update_conversion', id: updatedConv.id });
  };

  const handleDeleteConversion = async (id: string) => {
    setConversions(conversions.filter(c => c.id !== id));
    const res = await persistDeleteConversion(id, conversions);
    if (res.conversions) setConversions(res.conversions);
    if (reportSaveResult('the conversion', res)) broadcastCatalogMutation({ action: 'delete_conversion', id });
  };

  const handleResetConversions = async () => {
    if (window.confirm('Are you sure you want to restore conversions to standard defaults? This will overwrite manual changes.')) {
      const previous = conversions;
      setConversions(initialConversions);
      try {
        const { error } = await supabase.from('conversions').upsert(initialConversions);
        if (error) throw error;
        await reloadCatalogFromDatabase();
        broadcastCatalogMutation({ action: 'reset_conversions' });
      } catch (e: any) {
        setConversions(previous);
        console.error('Conversions reset failed:', e);
        notify.error('Could not restore default conversions. Nothing was changed.');
      }
    }
  };

  // Gas Config Changes (Targeted Persistence)
  const handleGasConfigChange = async (newGas: GasConfig) => {
    setGasConfig(newGas);
    const seq = ++gasSaveSeq.current;
    gasSaveInFlight.current += 1;
    try {
      const res = await persistSaveGasConfig(newGas, recipes, ingredients, conversions);
      if (seq !== gasSaveSeq.current) return;
      if (!res.success) {
        console.error('Save failed (gas settings):', res.error);
        setGasConfig(lastSavedGas.current);
        notify.error('Could not save the gas settings. The previous values were restored.');
        return;
      }
      lastSavedGas.current = newGas;
      broadcastCatalogMutation({ action: 'update_gas_config' });
    } finally {
      gasSaveInFlight.current -= 1;
    }
  };

  // Recipes actions (Targeted Persistence)
  const handleSaveRecipe = async (recipeToSave: Recipe, newIngredientsToRegister: Ingredient[]) => {
    const res = await persistSaveRecipe(
      recipeToSave,
      newIngredientsToRegister,
      recipes,
      ingredients,
      conversions,
      gasConfig
    );
    if (reportSaveResult('the recipe', res)) {
      setRecipes(res.recipes);
      setIngredients(res.ingredients);
      setSelectedRecipeId(recipeToSave.id);
      setIsEditing(false);
      setEditingRecipeId(null);
      broadcastCatalogMutation({ action: 'save_recipe', id: recipeToSave.id });
    }
  };

  const handleAIConfirmRecipe = (
    recipeToSave: Recipe,
    newIngredientsToRegister: Ingredient[],
    newConversionsToSave?: TeaspoonConversion[]
  ) => {
    if (newConversionsToSave && newConversionsToSave.length > 0) {
      setConversions(prev => [...newConversionsToSave, ...prev]);
    }
    void handleSaveRecipe(recipeToSave, newIngredientsToRegister);
  };

  const handleDuplicateRecipe = async (recipeId: string) => {
    const source = recipes.find(r => r.id === recipeId);
    if (!source) return;

    const dupRecipe: Recipe = {
      ...source,
      id: `rec_dup_${Date.now()}`,
      name: `${source.name} (Copy)`,
      createdAt: new Date().toISOString(),
    };

    await handleSaveRecipe(dupRecipe, []);
    setSelectedRecipeId(dupRecipe.id);
    setIsEditing(false);
  };

  const handleDeleteRecipe = async (recipeId: string) => {
    const res = await persistDeleteRecipe(recipeId, recipes);
    if (reportSaveResult('the recipe', res)) {
      setRecipes(res.recipes);
      if (selectedRecipeId === recipeId) {
        setSelectedRecipeId(res.recipes.length > 0 ? res.recipes[0].id : null);
      }
      setIsEditing(false);
      broadcastCatalogMutation({ action: 'delete_recipe', id: recipeId });
    }
  };




  // Active editors trigger
  const triggerCreateRecipe = () => {
    setEditingRecipeId(null);
    setIsEditing(true);
  };

  const triggerEditRecipe = (recipeId: string) => {
    setEditingRecipeId(recipeId);
    setIsEditing(true);
  };

  // Recipe selections
  const activeRecipe = recipes.find(r => r.id === selectedRecipeId) || null;
  const filteredRecipesList = recipes.filter(r =>
    r.name.toLowerCase().includes(recipeSearch.toLowerCase())
  );

  return (
    <div className="min-h-screen bg-slate-50/50 text-slate-800 font-sans flex flex-col antialiased">
      <Toaster />
      
      {/* Visual Navigation Banner */}
      <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-md border-b border-slate-100/90 shadow-2xs">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-linear-to-tr from-teal-600 to-sky-500 text-white rounded-2xl shadow-sm">
              <ChefHat className="w-6 h-6 animate-pulse" />
            </div>
            <div>
              <h1 className="text-lg font-extrabold text-slate-900 tracking-tight flex items-center gap-1.5 leading-none">
                Food Costing Calculator
                <span className="text-[10px] bg-teal-50 text-teal-600 px-1.5 py-0.5 rounded font-mono font-bold uppercase tracking-wider">
                  CP Engine
                </span>
              </h1>
              <p className="text-[10px] text-slate-400 mt-1 uppercase font-bold tracking-widest font-mono">
                Responsive Food Yield Cost Price Auditor
              </p>
            </div>
          </div>

          <div className="hidden md:flex items-center gap-3">
            <span className="text-xs text-slate-400 font-mono font-semibold">
              Live Cooking Clock: {new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' })}
            </span>
          </div>
        </div>
      </header>

      {/* Main Workspace Stage */}
      <main className="flex-1 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 w-full grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        
        {/* Left Column stage: Dishes & Active costing audits (7 cols) */}
        <div className="lg:col-span-7 space-y-6">
          
          {isEditing ? (
            <RecipeEditor
              recipe={recipes.find(r => r.id === editingRecipeId) || null}
              ingredientsList={ingredients}
              onSave={handleSaveRecipe}
              onCancel={() => {
                setIsEditing(false);
                setEditingRecipeId(null);
              }}
            />
          ) : (
            <>
              {/* Recipe Selector Panel */}
              <div className="bg-white rounded-3xl border border-slate-100 shadow-sm p-6 space-y-4">
                <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
                  <div>
                    <h3 className="font-bold text-slate-800 text-base flex items-center gap-2">
                      <Layers className="w-4 h-4 text-teal-500" />
                      Dishes & Menu Recipes
                    </h3>
                    <p className="text-xs text-slate-400">Default serving costs update when ingredients or gas rates change</p>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      onClick={handleExportDishCosts}
                      className="flex items-center gap-1.5 px-3 py-2 text-teal-700 hover:text-white hover:bg-teal-600 border border-teal-200 hover:border-teal-600 font-bold text-xs uppercase tracking-wider rounded-xl transition whitespace-nowrap cursor-pointer"
                      title="Export dishes cost price sheet"
                    >
                      <Download className="w-4 h-4" />
                      Export Excel
                    </button>
                    <button
                      onClick={() => setIsAIImportOpen(true)}
                      className="flex items-center gap-1.5 px-3.5 py-2 bg-gradient-to-r from-teal-600 to-sky-600 hover:from-teal-700 hover:to-sky-700 text-white font-bold text-xs uppercase tracking-wider rounded-xl hover:shadow-xs shadow-2xs transition whitespace-nowrap cursor-pointer"
                      title="Import recipe using natural language"
                    >
                      <Sparkles className="w-4 h-4" />
                      AI Import
                    </button>
                    <button
                      onClick={triggerCreateRecipe}
                      className="flex items-center gap-1.5 px-4 py-2 bg-teal-600 hover:bg-teal-700 text-white font-bold text-xs uppercase tracking-wider rounded-xl hover:shadow-xs shadow-2xs transition whitespace-nowrap cursor-pointer"
                    >
                      <Plus className="w-4 h-4" />
                      New Recipe
                    </button>
                  </div>
                </div>

                {/* Recipe lists filters */}
                <div className="relative">
                  <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                  <input
                    type="text"
                    value={recipeSearch}
                    onChange={e => setRecipeSearch(e.target.value)}
                    placeholder="Search saved recipes by name..."
                    className="w-full pl-10 pr-4 py-2.5 text-sm bg-slate-50/70 hover:bg-slate-50 border border-slate-100/80 focus:bg-white focus:ring-2 focus:ring-teal-500/20 focus:border-teal-500 outline-none rounded-xl transition font-medium text-slate-600"
                  />
                </div>

                {/* Recipe selection rows */}
                <div className="max-h-72 overflow-y-auto pr-1 border border-slate-100 rounded-2xl divide-y divide-slate-100">
                  {filteredRecipesList.length === 0 ? (
                    <div className="text-center py-6 text-slate-400">
                      <p className="text-xs font-semibold">No recipes matches found</p>
                      <button
                        onClick={() => setRecipeSearch('')}
                        className="text-xs text-teal-600 underline font-medium mt-1 cursor-pointer"
                      >
                        Clear search filter
                      </button>
                    </div>
                  ) : (
                    filteredRecipesList.map(r => {
                      const isActive = selectedRecipeId === r.id;
                      const isComplete = recipeValidationMap[r.id] ?? true;
                      const dishCost = dishServingCosts.find(cost => cost.recipeId === r.id);
                      const servingQuantity = dishCost?.defaultServingAmount ?? getDefaultServingAmount(r);
                      const displayedLabel = dishCost?.defaultServingUnit ?? getDefaultServingUnit(r);
                      const servingCost = dishCost?.costPrice ?? 0;

                      return (
                        <button
                          key={r.id}
                          onClick={() => setSelectedRecipeId(r.id)}
                          className={`w-full px-4 py-3 text-left cursor-pointer select-none transition-all grid grid-cols-12 gap-3 items-center ${
                            isActive
                              ? 'bg-teal-50/60'
                              : 'bg-white hover:bg-slate-50/80'
                          }`}
                        >
                          <div className="col-span-6 min-w-0">
                            <div className="min-w-0 flex items-center gap-1.5">
                              <span className="font-bold text-slate-700 text-sm line-clamp-1">
                                {r.name}
                              </span>
                              {!isComplete && (
                                <span className="text-[9px] font-bold text-amber-600 bg-amber-50 px-1 py-0.5 rounded border border-amber-200 shrink-0">
                                  Draft
                                </span>
                              )}
                            </div>
                            <span className="text-[10px] text-slate-400 font-mono">
                              {r.ingredients.length} items | {r.cookingTimeMins} min cooked
                            </span>
                          </div>

                          <div className="col-span-3 text-xs text-slate-500 font-semibold">
                            {servingQuantity} {displayedLabel}
                          </div>
                          <div className="col-span-3 text-right font-mono text-sm font-extrabold whitespace-nowrap">
                            {isComplete ? (
                              <span className="text-teal-600">Rs {servingCost.toFixed(2)}</span>
                            ) : (
                              <span className="text-amber-600 text-xs font-bold" title="Incomplete costing">
                                ~Rs {servingCost.toFixed(2)}
                              </span>
                            )}
                          </div>
                        </button>
                      );
                    })
                  )}
                </div>
              </div>

              {/* Costing breakdown stage sheet */}
              {activeRecipe ? (
                <RecipeDetail
                  recipe={activeRecipe}
                  ingredients={ingredients}
                  conversions={conversions}
                  gasConfig={gasConfig}
                  onEdit={triggerEditRecipe}
                  onDuplicate={handleDuplicateRecipe}
                  onDelete={handleDeleteRecipe}
                />
              ) : (
                <div className="bg-white rounded-3xl border border-slate-100 shadow-sm p-10 text-center text-slate-400">
                  <UtensilsCrossed className="w-12 h-12 text-slate-300 mx-auto mb-3" />
                  <p className="text-sm font-semibold">No Dish Recipe Selected</p>
                  <p className="text-xs text-slate-400/80 mt-1 max-w-sm mx-auto">
                    Please register or select an existing recipe from the list above to audit ingredient ratios and fuel rates.
                  </p>
                </div>
              )}
            </>
          )}
        </div>

        {/* Right Column stage: Ingredients database, Conversions & Gas module (5 cols) */}
        <div className="lg:col-span-5 space-y-6">
          
          {/* Tabs header controller */}
          <div className="bg-white p-1.5 rounded-2xl border border-slate-100 shadow-sm flex items-center justify-between gap-1">
            <button
              onClick={() => setActiveTab('ingredients')}
              className={`flex-1 flex flex-col sm:flex-row items-center justify-center gap-1.5 py-2 px-1 text-center rounded-xl transition duration-150 cursor-pointer ${
                activeTab === 'ingredients'
                  ? 'bg-teal-600 text-white shadow-xs'
                  : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              <Apple className="w-4 h-4" />
              <span className="text-xs font-bold uppercase tracking-wider">Materials</span>
            </button>

            <button
              onClick={() => setActiveTab('gas')}
              className={`flex-1 flex flex-col sm:flex-row items-center justify-center gap-1.5 py-2 px-1 text-center rounded-xl transition duration-150 cursor-pointer ${
                activeTab === 'gas'
                  ? 'bg-rose-600 text-white shadow-xs'
                  : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              <Flame className="w-4 h-4" />
              <span className="text-xs font-bold uppercase tracking-wider">Gas</span>
            </button>

            <button
              onClick={() => setActiveTab('conversions')}
              className={`flex-1 flex flex-col sm:flex-row items-center justify-center gap-1.5 py-2 px-1 text-center rounded-xl transition duration-150 cursor-pointer ${
                activeTab === 'conversions'
                  ? 'bg-amber-500 text-white shadow-xs'
                  : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              <Scale className="w-4 h-4" />
              <span className="text-xs font-bold uppercase tracking-wider">tsp weights</span>
            </button>
          </div>

          {/* Active Tab Panel renderer */}
          <div className="h-full">
            {activeTab === 'ingredients' && (
              <IngredientManager
                ingredients={ingredients}
                recipesCountMap={recipesCountMap}
                onAdd={handleAddIngredient}
                onEdit={handleEditIngredient}
                onDelete={handleDeleteIngredient}
                onBulkImport={handleBulkImportIngredients}
              />
            )}

            {activeTab === 'gas' && (
              <GasCostCalculator
                config={gasConfig}
                onChange={handleGasConfigChange}
              />
            )}

            {activeTab === 'conversions' && (
              <ConversionsManager
                conversions={conversions}
                onAdd={handleAddConversion}
                onEdit={handleEditConversion}
                onDelete={handleDeleteConversion}
                onReset={handleResetConversions}
              />
            )}
          </div>
        </div>
      </main>

      {/* AI Conversational Assistant Modal */}
      <AIKitchenAssistantModal
        isOpen={isAIImportOpen}
        onClose={() => setIsAIImportOpen(false)}
        ingredientsList={ingredients}
        conversionsList={conversions}
        gasConfig={gasConfig}
        recipesList={recipes}
        onApplySuccess={(data) => {
          setIngredients(data.updatedIngredients);
          setConversions(data.updatedConversions);
          setGasConfig(data.updatedGasConfig);
          setRecipes(data.updatedRecipes);
          if (data.updatedRecipes.length > 0) {
            setSelectedRecipeId(data.updatedRecipes[0].id);
          }
        }}
      />

      {/* Page Footer */}
      <footer className="mt-auto bg-slate-900 text-white border-t border-slate-800 py-6">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col md:flex-row justify-between items-center gap-4 text-xs select-none">
          <div className="space-y-1">
            <p className="font-semibold text-slate-300">Food Costing Calculator CP Engine</p>
            <p className="text-slate-500 font-mono">Precision accounting metrics for professional smart kitchens</p>
          </div>
          <div className="flex items-center gap-2 text-slate-500 font-medium">
            <span>Responsive Native Web Application</span>
            <span>•</span>
            <span>Local Persistent Ledger (No Login Required)</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
