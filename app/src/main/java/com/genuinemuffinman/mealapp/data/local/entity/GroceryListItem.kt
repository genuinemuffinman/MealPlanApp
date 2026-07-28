package com.genuinemuffinman.mealapp.data.local.entity

import androidx.room.Entity
import androidx.room.Index
import androidx.room.PrimaryKey

@Entity(
    tableName = "grocery_list_items",
    indices = [Index("householdId")]
)
data class GroceryListItem(
    @PrimaryKey(autoGenerate = true) val id: Long = 0,
    val householdId: String = "default",
    val name: String,
    val quantity: Double,
    val unit: String,
    val category: String,
    val isChecked: Boolean = false,
    val source: ItemSource  // enum
)

enum class ItemSource { MANUAL, MEALPLAN }
