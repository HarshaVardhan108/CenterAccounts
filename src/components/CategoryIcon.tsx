import React from 'react';
import {
  Apple,
  Bike,
  Bus,
  Car,
  ChefHat,
  Droplets,
  Flame,
  Flower2,
  Fuel,
  Home,
  Leaf,
  Milk,
  MoreHorizontal,
  Printer,
  ShoppingBag,
  Utensils,
  Zap,
} from 'lucide-react';
import { CategoryMeta } from '../constants';

interface Props {
  iconKey: CategoryMeta['iconKey'];
  className?: string;
}

export const CategoryIcon: React.FC<Props> = ({ iconKey, className = 'w-5 h-5' }) => {
  switch (iconKey) {
    case 'vegetables':
      return <Leaf className={className} />;
    case 'flowers':
      return <Flower2 className={className} />;
    case 'auto':
      return <Car className={className} />;
    case 'milk':
      return <Milk className={className} />;
    case 'grocery':
      return <ShoppingBag className={className} />;
    case 'fuel':
      return <Fuel className={className} />;
    case 'gas':
      return <Flame className={className} />;
    case 'fruits':
      return <Apple className={className} />;
    case 'rent':
      return <Home className={className} />;
    case 'maintenance':
      return <Bike className={className} />;
    case 'prasadam':
      return <Utensils className={className} />;
    case 'electricity':
      return <Zap className={className} />;
    case 'cook':
      return <ChefHat className={className} />;
    case 'bus':
      return <Bus className={className} />;
    case 'water':
      return <Droplets className={className} />;
    case 'stationary':
      return <Printer className={className} />;
    default:
      return <MoreHorizontal className={className} />;
  }
};
