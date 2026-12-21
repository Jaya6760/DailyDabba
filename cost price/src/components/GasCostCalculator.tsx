/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import { GasConfig } from '../types';
import { calculateGasCosts } from '../utils';
import { sanitizeDecimalInput, parseDecimalDraft } from '../utils/numberInput';
import { notify } from '../services/notify';
import { Flame, Info, DollarSign, Scale, Hourglass } from 'lucide-react';

interface GasCostCalculatorProps {
  config: GasConfig;
  onChange: (newConfig: GasConfig) => void;
}

export default function GasCostCalculator({ config, onChange }: GasCostCalculatorProps) {
  const [cylinderPrice, setCylinderPrice] = useState(config.cylinderPrice.toString());
  const [cylinderWeight, setCylinderWeight] = useState(config.cylinderWeightKg.toString());
  const [consumptionRate, setConsumptionRate] = useState(config.consumptionRateKgHour.toString());
  const [focusedField, setFocusedField] = useState<'price' | 'weight' | 'rate' | null>(null);

  useEffect(() => {
    if (focusedField !== 'price') {
      setCylinderPrice(config.cylinderPrice.toString());
    }
  }, [config.cylinderPrice, focusedField]);

  useEffect(() => {
    if (focusedField !== 'weight') {
      setCylinderWeight(config.cylinderWeightKg.toString());
    }
  }, [config.cylinderWeightKg, focusedField]);

  useEffect(() => {
    if (focusedField !== 'rate') {
      setConsumptionRate(config.consumptionRateKgHour.toString());
    }
  }, [config.consumptionRateKgHour, focusedField]);

  const handlePriceChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setCylinderPrice(sanitizeDecimalInput(e.target.value));
  };

  const handleWeightChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setCylinderWeight(sanitizeDecimalInput(e.target.value));
  };

  const handleRateChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setConsumptionRate(sanitizeDecimalInput(e.target.value));
  };

  const commitField = (field: 'price' | 'weight' | 'rate') => {
    if (field === 'price') {
      const val = parseDecimalDraft(cylinderPrice);
      if (val === null || val < 0) {
        setCylinderPrice(config.cylinderPrice.toString());
        notify.error('Enter a valid number for Cylinder Price.');
        return;
      }
      if (val !== config.cylinderPrice) {
        onChange({ ...config, cylinderPrice: val });
      }
    } else if (field === 'weight') {
      const val = parseDecimalDraft(cylinderWeight);
      if (val === null || val <= 0) {
        setCylinderWeight(config.cylinderWeightKg.toString());
        notify.error('Enter a valid number for Cylinder Weight.');
        return;
      }
      if (val !== config.cylinderWeightKg) {
        onChange({ ...config, cylinderWeightKg: val });
      }
    } else {
      const val = parseDecimalDraft(consumptionRate);
      if (val === null || val < 0) {
        setConsumptionRate(config.consumptionRateKgHour.toString());
        notify.error('Enter a valid number for Consumption.');
        return;
      }
      if (val !== config.consumptionRateKgHour) {
        onChange({ ...config, consumptionRateKgHour: val });
      }
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.currentTarget.blur();
    }
  };

  const parsedPrice = parseDecimalDraft(cylinderPrice);
  const parsedWeight = parseDecimalDraft(cylinderWeight);
  const parsedRate = parseDecimalDraft(consumptionRate);
  const previewConfig: GasConfig = {
    cylinderPrice: parsedPrice !== null ? parsedPrice : config.cylinderPrice,
    cylinderWeightKg: parsedWeight !== null && parsedWeight > 0 ? parsedWeight : config.cylinderWeightKg,
    consumptionRateKgHour: parsedRate !== null ? parsedRate : config.consumptionRateKgHour,
  };

  const calcs = calculateGasCosts(previewConfig);

  return (
    <div id="gas-cost-calculator" className="bg-white rounded-2xl shadow-sm border border-slate-100 p-6">
      <div className="flex items-center gap-3 mb-5">
        <div className="p-2 bg-rose-50 text-rose-600 rounded-xl">
          <Flame className="w-5 h-5 fill-rose-100" />
        </div>
        <div>
          <h3 className="font-semibold text-slate-800 text-lg">Gas Cost Module</h3>
          <p className="text-xs text-slate-400">Calculate active cooking fuel cost</p>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6">
        {/* Cylinder Price */}
        <div className="space-y-1">
          <label className="text-xs font-semibold text-slate-500 uppercase tracking-wider block">
            Cylinder Price (₹)
          </label>
          <div className="relative rounded-xl overflow-hidden shadow-sm">
            <span className="absolute inset-y-0 left-0 pl-3 flex items-center text-slate-400 font-medium">
              ₹
            </span>
            <input
              type="text"
              inputMode="decimal"
              value={cylinderPrice}
              onFocus={() => setFocusedField('price')}
              onChange={handlePriceChange}
              onBlur={() => {
                commitField('price');
                setFocusedField(null);
              }}
              onKeyDown={handleKeyDown}
              className="w-full pl-8 pr-4 py-2.5 text-sm font-semibold bg-slate-50 border border-slate-100 focus:bg-white focus:ring-2 focus:ring-teal-500/20 focus:border-teal-500 outline-none rounded-xl transition-all"
              placeholder="e.g., 950"
            />
          </div>
        </div>

        {/* Cylinder Weight */}
        <div className="space-y-1">
          <label className="text-xs font-semibold text-slate-500 uppercase tracking-wider block">
            Cylinder Weight (kg)
          </label>
          <div className="relative rounded-xl overflow-hidden shadow-sm">
            <input
              type="text"
              inputMode="decimal"
              value={cylinderWeight}
              onFocus={() => setFocusedField('weight')}
              onChange={handleWeightChange}
              onBlur={() => {
                commitField('weight');
                setFocusedField(null);
              }}
              onKeyDown={handleKeyDown}
              className="w-full px-4 py-2.5 text-sm font-semibold bg-slate-50 border border-slate-100 focus:bg-white focus:ring-2 focus:ring-teal-500/20 focus:border-teal-500 outline-none rounded-xl transition-all"
              placeholder="e.g., 14.2"
            />
            <span className="absolute inset-y-0 right-0 pr-3 flex items-center text-slate-400 text-xs">
              kg
            </span>
          </div>
        </div>

        {/* Consumption Rate */}
        <div className="space-y-1">
          <label className="text-xs font-semibold text-slate-500 uppercase tracking-wider block">
            Consumption (kg/hr)
          </label>
          <div className="relative rounded-xl overflow-hidden shadow-sm">
            <input
              type="text"
              inputMode="decimal"
              value={consumptionRate}
              onFocus={() => setFocusedField('rate')}
              onChange={handleRateChange}
              onBlur={() => {
                commitField('rate');
                setFocusedField(null);
              }}
              onKeyDown={handleKeyDown}
              className="w-full px-4 py-2.5 text-sm font-semibold bg-slate-50 border border-slate-100 focus:bg-white focus:ring-2 focus:ring-teal-500/20 focus:border-teal-500 outline-none rounded-xl transition-all"
              placeholder="e.g., 0.25"
            />
            <span className="absolute inset-y-0 right-0 pr-3 flex items-center text-slate-400 text-xs">
              kg/hr
            </span>
          </div>
        </div>
      </div>

      {/* Calculated outputs section */}
      <div className="bg-slate-50/70 border border-slate-50 rounded-xl p-4 space-y-4">
        <h4 className="text-xs font-bold text-slate-400 uppercase tracking-wider">Formula & Calculations</h4>
        
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="bg-white rounded-lg p-3 border border-slate-100 flex items-center gap-3">
            <span className="p-1 px-2.5 bg-sky-50 text-sky-600 rounded-md font-mono text-sm">₹/kg</span>
            <div>
              <p className="text-xs font-medium text-slate-400">Gas Cost per kg</p>
              <p className="font-mono text-base font-bold text-slate-700">
                ₹{calcs.costPerKg.toFixed(2)}
              </p>
            </div>
          </div>

          <div className="bg-white rounded-lg p-3 border border-slate-100 flex items-center gap-3">
            <span className="p-1 px-2.5 bg-amber-50 text-amber-600 rounded-md font-mono text-sm">₹/hr</span>
            <div>
              <p className="text-xs font-medium text-slate-400">Gas Cost per Hour</p>
              <p className="font-mono text-base font-bold text-slate-700">
                ₹{calcs.costPerHour.toFixed(2)}
              </p>
            </div>
          </div>

          <div className="bg-white rounded-lg p-3 border border-slate-100 flex items-center gap-3">
            <span className="p-1 px-1.5 bg-rose-50 text-rose-600 rounded-md font-mono text-sm">₹/min</span>
            <div>
              <p className="text-xs font-medium text-slate-400">Gas Cost per Minute</p>
              <p className="font-mono text-base font-bold text-teal-600">
                ₹{calcs.costPerMinute.toFixed(4)}
              </p>
            </div>
          </div>
        </div>

        <div className="text-xs text-slate-400/80 leading-relaxed border-t border-slate-100 pt-3 flex items-start gap-2">
          <Info className="w-3.5 h-3.5 text-slate-400 shrink-0 mt-0.5" />
          <div>
            <p>
              Gas Cost/kg = ₹{previewConfig.cylinderPrice} / {previewConfig.cylinderWeightKg} kg = <strong>₹{calcs.costPerKg.toFixed(2)}</strong>.
            </p>
            <p>
              Gas Cost/Hour = ₹{calcs.costPerKg.toFixed(2)} × {previewConfig.consumptionRateKgHour} kg = <strong>₹{calcs.costPerHour.toFixed(2)}</strong>.
            </p>
            <p>
              Gas Cost/Minute = ₹{calcs.costPerHour.toFixed(2)} / 60 = <strong className="text-teal-600">₹{calcs.costPerMinute.toFixed(4)}</strong> which will be used in culinary costing.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
