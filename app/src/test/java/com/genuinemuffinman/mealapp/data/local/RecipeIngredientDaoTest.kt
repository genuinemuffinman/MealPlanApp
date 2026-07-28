package com.genuinemuffinman.mealapp.data.local

import com.google.common.truth.Truth.assertThat
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.runBlocking
import org.junit.Before
import org.junit.Test

class RecipeIngredientDaoTest {
    private lateinit var db: MealAppDatabase
    private lateinit var dao: RecipeIngredientDao

    @Before
    fun setup() {
        db = Room.inMemoryDatabaseBuilder(
            androidx.test.core.app.ApplicationProvider.getApplicationContext(),
            MealAppDatabase::class.java
        ).build()
        dao = db.recipeIngredientDao()
    }

    @Test
    fun insertAndObserveForRecipe() = runBlocking {
        val recipeId = db.recipeDao().insert(
            Recipe("R", "[]", null, null, null, null, System.currentTimeMillis(), System.currentTimeMillis())
        )
        dao.insert(RecipeIngredient(recipeId = recipeId, name = "onion", quantity = 2.0, unit = "whole"))
        dao.insert(RecipeIngredient(recipeId = recipeId, name = "bell pepper", quantity = 3.0, unit = "whole"))

        val ingredients = dao.observeForRecipe(recipeId).first()
        assertThat(ingredients).hasSize(2)
        assertThat(ingredients.map { it.name }).containsExactly("bell pepper", "onion")
    }

    @Test
    fun deleteForRecipeRemovesOnlyThatRecipe() = runBlocking {
        val id1 = db.recipeDao().insert(
            Recipe("R1", "[]", null, null, null, null, System.currentTimeMillis(), System.currentTimeMillis())
        )
        val id2 = db.recipeDao().insert(
            Recipe("R2", "[]", null, null, null, null, System.currentTimeMillis(), System.currentTimeMillis())
        )
        dao.insert(RecipeIngredient(recipeId = id1, name = "x", quantity = 1.0, unit = "u"))
        dao.insert(RecipeIngredient(recipeId = id2, name = "y", quantity = 2.0, unit = "u"))

        dao.deleteForRecipe(id1)
        assertThat(dao.getForRecipe(id1)).isEmpty()
        assertThat(dao.getForRecipe(id2)).hasSize(1)
    }
}
