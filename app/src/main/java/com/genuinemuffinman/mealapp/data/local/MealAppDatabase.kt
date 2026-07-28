package com.genuinemuffinman.mealapp.data.local

import androidx.room.Database
import androidx.room.RoomDatabase
import androidx.room.TypeConverters

@Database(
    entities = [
        Recipe::class,
        RecipeIngredient::class,
        MealPlanWeek::class,
        MealPlanEntry::class,
        PantryItem::class,
        GroceryListItem::class
    ],
    version = 1,
    exportSchema = false
)
@TypeConverters(AppTypeConverters::class)
abstract class MealAppDatabase : RoomDatabase() {
    abstract fun recipeDao(): RecipeDao
    abstract fun recipeIngredientDao(): RecipeIngredientDao
    abstract fun mealPlanWeekDao(): MealPlanWeekDao
    abstract fun mealPlanEntryDao(): MealPlanEntryDao
    abstract fun pantryItemDao(): PantryItemDao
    abstract fun groceryListItemDao(): GroceryListItemDao
}
